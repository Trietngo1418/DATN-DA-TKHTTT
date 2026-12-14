"""Story 9.3 (FR-42, NFR-18, NFR-20; AD-20, AD-21): AI phân loại ảnh Báo hỏng chạy nền.

Không có khóa AI nên dùng `FakeLlm`; kho ảnh không giữ tên tệp gốc, nên tên gửi `FakeLlm` dựng từ
lời mô tả ("Lốp xẹp" ra loại lốp, "Khung gãy, hỏng nặng" ra gãy vỡ mức nặng).
"""

import io
import time
from collections.abc import Awaitable, Callable, Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY
from PIL import Image
from sqlalchemy import select

from app.core import clock
from app.core.enums import UserRole, VehicleStatus
from app.integrations import media
from app.integrations.ai import set_llm
from app.integrations.ai.fake import FakeLlm
from app.integrations.ai.port import DamageVerdict, Photo, PhotoRequest
from app.integrations.media.local import LocalMediaStore
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet.models import MaintenancePeriod, Vehicle
from app.modules.maintenance import damage_ai
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.seed.catalog import seed_all

ME = "/api/v1/me/damage-reports"
CASES = "/api/v1/me/cases"
STAFF = "/api/v1/staff/damage-reports"


def _keys(x: Any) -> Iterator[str]:
    """Mọi khóa ở mọi tầng của một JSON."""
    if isinstance(x, dict):
        for k, v in x.items():
            yield k
            yield from _keys(v)
    elif isinstance(x, list):
        for v in x:
            yield from _keys(v)


class _Stub:
    """Bọc `FakeLlm`: chạy `before` trong lúc "AI đang nghĩ", có thể đổi tên ảnh gửi đi."""

    def __init__(
        self,
        inner: FakeLlm,
        before: Callable[[], Awaitable[None]] | None = None,
        filename: str | None = None,
    ) -> None:
        self.inner, self.before, self.filename = inner, before, filename

    async def classify_damage_photo(self, photo: Photo, description: str | None) -> DamageVerdict:
        if self.before is not None:
            await self.before()
        if self.filename is not None:
            photo = photo.model_copy(update={"filename": self.filename})
        return await self.inner.classify_damage_photo(photo, description)


@pytest.fixture
def env(tmp_path: Path) -> Iterator[FakeLlm]:
    fc = clock.FakeClock(datetime.now(UTC).replace(microsecond=0))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    media.set_media_store(LocalMediaStore(tmp_path))
    llm = FakeLlm()
    set_llm(llm)
    yield llm
    set_llm(None)
    media.set_media_store(None)
    clock.reset_clock()
    catalog_settings.clear_cache()


def _photo() -> list[tuple[str, tuple[str, bytes, str]]]:
    out = io.BytesIO()
    Image.new("RGB", (64, 48), (90, 90, 90)).save(out, format="PNG")
    return [("photos", ("IMG_0001.png", out.getvalue(), "image/png"))]


def _form(code: str, description: str) -> dict[str, str]:
    return {"vehicle_code": code, "category": "brake", "description": description}


async def _status(sm, code: str) -> str:
    async with sm() as s:
        return (await s.execute(select(Vehicle.status).where(Vehicle.code == code))).scalar_one()


@pytest.mark.req("FR-42")
def test_lop_xep_ra_loai_lop_gay_khung_ra_nang_va_xe_vao_bao_tri(run_db, env: FakeLlm) -> None:
    async def body(sm):
        stop = damage_ai.install(lambda: sm)
        try:
            await seed_all(sm, KEY)
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
            async with client_for(sm) as c:
                t0 = time.perf_counter()
                tire = await c.post(
                    ME, data=_form("N-05", "Lốp xẹp"), files=_photo(), headers=bearer(u)
                )
                frame = await c.post(
                    ME,
                    data=_form("N-06", "Khung gãy, hỏng nặng"),
                    files=_photo(),
                    headers=bearer(u),
                )
                await damage_ai.drain()
                took = time.perf_counter() - t0
                tid, fid = tire.json()["id"], frame.json()["id"]
                tire_staff = (await c.get(f"{STAFF}/{tid}", headers=bearer(op))).json()
                frame_staff = (await c.get(f"{STAFF}/{fid}", headers=bearer(op))).json()
                mine = [
                    await c.get(CASES, headers=bearer(u)),
                    await c.get(f"{CASES}/damage/{fid}", headers=bearer(u)),
                ]
                # Nhân viên sửa loại: cột chính thức đổi, ai_* giữ nguyên.
                await c.patch(
                    f"{STAFF}/{tid}",
                    json={"claim": True, "category": "other"},
                    headers=bearer(op),
                )
                edited = (await c.get(f"{STAFF}/{tid}", headers=bearer(op))).json()
            async with sm() as s:
                period = (
                    await s.execute(
                        select(MaintenancePeriod.note)
                        .join(Vehicle, Vehicle.id == MaintenancePeriod.vehicle_id)
                        .where(Vehicle.code == "N-06", MaintenancePeriod.ended_at.is_(None))
                    )
                ).scalar_one()
                history = (
                    await s.execute(
                        select(DamageReportChange.actor_id, DamageReportChange.changes).where(
                            DamageReportChange.report_id == tid
                        )
                    )
                ).all()
            return (
                took,
                tire_staff,
                frame_staff,
                mine,
                edited,
                period,
                history,
                await _status(sm, "N-05"),
                await _status(sm, "N-06"),
            )
        finally:
            stop()

    took, tire, frame, mine, edited, period, history, n05, n06 = run_db(body)
    assert took <= 10
    assert (tire["ai_category"], tire["ai_severity"]) == ("tire", "minor")
    assert (tire["category"], tire["severity"]) == ("tire", "minor")
    assert (frame["ai_category"], frame["ai_severity"]) == ("broken", "major")
    assert frame["severity"] == "major" and n06 == VehicleStatus.MAINTENANCE
    assert period == f"damage:{frame['id']}"
    assert n05 == VehicleStatus.AVAILABLE
    assert (edited["category"], edited["ai_category"]) == ("other", "tire")
    # Lần chép của AI ghi lịch sử với người sửa là hệ thống (NULL).
    assert (
        None,
        {"category": {"from": "brake", "to": "tire"}, "severity": {"from": None, "to": "minor"}},
    ) in [(a, ch) for a, ch in history]
    # Người thuê không thấy cột AI (AD-21).
    assert [r.status_code for r in mine] == [200, 200]
    assert len(mine[0].json()) == 2
    assert not any(k.startswith("ai_") for r in mine for k in _keys(r.json()))
    # Chỉ ảnh và lời mô tả đi tới AI.
    req = env.calls[0].request
    assert isinstance(req, PhotoRequest) and req.description == "Lốp xẹp"


@pytest.mark.req("NFR-20")
def test_nhan_vien_da_sua_thi_chi_ghi_goi_y_ai_loi_thi_chua_phan_loai(run_db, env) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            # Không cài handler: tự gọi `classify` sau khi nhân viên đã sửa phiếu.
            done = await c.post(
                ME, data=_form("N-05", "Khung gãy, hỏng nặng"), files=_photo(), headers=bearer(u)
            )
            broken = await c.post(
                ME, data=_form("N-07", "Phanh lỗi"), files=_photo(), headers=bearer(u)
            )
            did, bid = done.json()["id"], broken.json()["id"]
            await c.patch(
                f"{STAFF}/{did}", json={"claim": True, "severity": "minor"}, headers=bearer(op)
            )
        v1 = await damage_ai.classify(sm, did)
        # Dịch vụ AI lỗi (tên "error" là cách `FakeLlm` giả lỗi).
        v2 = await damage_ai.classify(sm, bid, _Stub(env, filename="error.jpg"))
        again = await damage_ai.classify(sm, did)  # đã có gợi ý: bỏ qua
        async with sm() as s:
            rows = {
                str(r.id): (r.ai_category, r.ai_severity, r.category, r.severity)
                for r in (await s.execute(select(DamageReport))).scalars()
            }
        return v1, v2, again, rows[did], rows[bid], await _status(sm, "N-05")

    v1, v2, again, done, broken, n05 = run_db(body)
    assert v1 is not None and again is None
    # Nhân viên đã đặt mức nhẹ: gợi ý "nặng" chỉ nằm ở ai_*, Xe không vào bảo trì; loại lỗi
    # nhân viên chưa sửa thì vẫn chép từ AI.
    assert done == ("broken", "major", "broken", "minor") and n05 == VehicleStatus.AVAILABLE
    assert v2 is not None and v2.meta.error == "api_error"
    assert broken == (None, None, "brake", None)


@pytest.mark.req("FR-42")
def test_nhan_viec_trong_luc_ai_chay_van_chep_phieu_da_xong_chi_ghi_goi_y(run_db, env) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        frame = "Khung gãy, hỏng nặng"
        async with client_for(sm) as c:
            claimed = await c.post(ME, data=_form("N-05", frame), files=_photo(), headers=bearer(u))
            closed = await c.post(ME, data=_form("N-07", frame), files=_photo(), headers=bearer(u))
            cid, xid = claimed.json()["id"], closed.json()["id"]

            async def claim() -> None:  # chỉ nhận việc, chưa sửa loại hay mức
                r = await c.patch(f"{STAFF}/{cid}", json={"claim": True}, headers=bearer(op))
                assert r.status_code == 200

            async def resolve() -> None:
                await c.patch(f"{STAFF}/{xid}", json={"claim": True}, headers=bearer(op))
                r = await c.patch(
                    f"{STAFF}/{xid}",
                    json={"severity": "minor", "status": "resolved"},
                    headers=bearer(op),
                )
                assert r.status_code == 200

            await damage_ai.classify(sm, cid, _Stub(env, before=claim))
            await damage_ai.classify(sm, xid, _Stub(env, before=resolve))
        async with sm() as s:
            rows = {
                str(r.id): (r.ai_category, r.ai_severity, r.category, r.severity, r.status)
                for r in (await s.execute(select(DamageReport))).scalars()
            }
            system_rows = (
                await s.execute(
                    select(DamageReportChange.report_id).where(
                        DamageReportChange.actor_id.is_(None)
                    )
                )
            ).scalars()
            system = [str(x) for x in system_rows]
        return rows[cid], rows[xid], system, cid, *[await _status(sm, k) for k in ("N-05", "N-07")]

    claimed, closed, system, cid, n05, n07 = run_db(body)
    assert claimed == ("broken", "major", "broken", "major", "new")
    assert n05 == VehicleStatus.MAINTENANCE
    assert closed == ("broken", "major", "brake", "minor", "resolved")
    assert n07 == VehicleStatus.AVAILABLE
    assert system == [cid]


def test_ten_anh_dung_tu_loi_mo_ta() -> None:
    assert damage_ai.photo_name("Lốp xẹp, đứt xích!") == "lop-xep-dut-xich.jpg"
    # Từ giả lỗi, giả chậm của `FakeLlm` không đi vào tên.
    assert damage_ai.photo_name("Phanh lỗi, bóp chậm") == "phanh-bop.jpg"
    assert damage_ai.photo_name("") == "bao-hong.jpg"
