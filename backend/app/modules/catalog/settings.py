"""Đọc và ghi cấu hình hệ thống FR-55 (AD-18). Đây là chỗ duy nhất chạm bảng `system_setting`.

`get` trả giá trị trong bảng, chưa có thì trả mặc định theo hồ sơ (`APP_PROFILE`). Kết quả
được cache trong bộ nhớ của tiến trình (một worker, AD-1). `set` kiểm miền, ghi dòng, ghi
nhật ký giá trị cũ và mới trong cùng giao dịch của người gọi, rồi xóa cache. Cache bị xóa
thêm một lần khi giao dịch kết thúc. Phiên đang ghi dở không đọc và không nạp cache, nên cache
chỉ chứa giá trị đã commit.

Nơi dùng giá trị phải chép nó lên bản ghi lúc tính (ví dụ `reservation.expires_at`), không
đọc lại về sau.
"""

import uuid

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, SessionTransaction

from app.core import audit, clock
from app.core import settings_registry as registry
from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.catalog import repo
from app.modules.catalog.schemas import SettingGroupOut, SettingOut, SettingsOut

AUDIT_ACTION = "setting.updated"
AUDIT_ENTITY = "system_setting"
# Đánh dấu phiên vừa ghi cấu hình mà chưa kết thúc giao dịch.
_DIRTY = "catalog_settings_dirty"

_cache: dict[str, int] = {}
# Tăng mỗi lần xóa cache. Người đọc đang chờ CSDL thấy số đổi thì không ghi kết quả cũ vào cache.
_generation = 0


def clear_cache() -> None:
    global _generation
    _generation += 1
    _cache.clear()


async def get(session: AsyncSession, key: str) -> int:
    """Giá trị hiện hành của `key`. Khóa không có trong registry thì ném `KeyError`."""
    registry.get_def(key)
    # Phiên đang có lần ghi chưa commit: đọc thẳng CSDL, không dùng và không nạp cache chung.
    dirty = session.info.get(_DIRTY, False)
    if not dirty and key in _cache:
        return _cache[key]
    generation = _generation
    row = await repo.get_setting_row(session, key)
    value = row.value if row is not None else registry.default_for(key, get_settings().app_profile)
    if not dirty and generation == _generation:
        _cache[key] = value
    return value


async def get_all(session: AsyncSession) -> dict[str, int]:
    return {key: await get(session, key) for key in registry.REGISTRY}


async def set(session: AsyncSession, key: str, value: object, *, actor: uuid.UUID | None) -> int:
    """Ghi giá trị mới trong giao dịch đang mở của người gọi. Sai thì ném `AppError` 422.

    Giá trị không đổi thì không ghi gì, kể cả nhật ký.
    """
    new = registry.validate(key, value)
    # Khóa theo khóa cấu hình, kể cả khi chưa có dòng nào để FOR UPDATE (lần ghi đầu).
    await session.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": f"system_setting:{key}"}
    )
    row = await repo.get_setting_row(session, key, for_update=True)
    old = row.value if row is not None else registry.default_for(key, get_settings().app_profile)
    if row is not None and old == new:
        return new
    _watch_transaction(session)
    session.info[_DIRTY] = True
    clear_cache()
    await repo.put_setting_row(session, row, key, new, actor, clock.now())
    await audit.record(session, actor, AUDIT_ACTION, AUDIT_ENTITY, key, old=old, new=new)
    return new


def _watch_transaction(session: AsyncSession) -> None:
    sync = session.sync_session
    if not event.contains(sync, "after_transaction_end", _on_transaction_end):
        event.listen(sync, "after_transaction_end", _on_transaction_end)


def _on_transaction_end(sync_session: Session, transaction: SessionTransaction) -> None:
    # Chạy cả khi commit, rollback, đóng phiên và khi savepoint kết thúc.
    clear_cache()
    if transaction.parent is None:
        sync_session.info.pop(_DIRTY, None)


# Màn Cấu hình hệ thống (story 6.5 phần 6.6, QT-29): mỗi lời gọi của endpoint một giao dịch.


async def screen(session: AsyncSession) -> SettingsOut:
    """Đủ 6 nhóm theo thứ tự registry, kèm giá trị hiện hành, mặc định và miền hợp lệ."""
    profile = get_settings().app_profile
    async with session.begin():
        values = await get_all(session)
    groups: dict[str, list[SettingOut]] = {}
    for d in registry.REGISTRY.values():
        groups.setdefault(d.group, []).append(
            SettingOut(
                key=d.key,
                value=values[d.key],
                default=registry.default_for(d.key, profile),
                min=d.min,
                max=d.max,
                unit=d.unit,
            )
        )
    return SettingsOut(groups=[SettingGroupOut(group=g, items=i) for g, i in groups.items()])


async def save(session: AsyncSession, values: dict[str, object], actor: uuid.UUID) -> SettingsOut:
    """Kiểm hết trước, sai ô nào báo ô đó và không lưu gì; đúng hết thì lưu trong một giao dịch."""
    fields = []
    for key, value in values.items():
        try:
            registry.validate(key, value)
        except AppError as exc:
            fields.append({"loc": ["body", "values", key], "type": exc.code.lower(), **exc.details})
    if fields:
        raise AppError(
            "VALIDATION_FAILED",
            "invalid setting values",
            status_code=422,
            details={"fields": fields},
        )
    async with session.begin():
        for key, value in values.items():
            await set(session, key, value, actor=actor)
    return await screen(session)
