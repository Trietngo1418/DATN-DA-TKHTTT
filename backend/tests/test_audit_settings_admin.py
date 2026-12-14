"""Story 6.5 (FR-38, FR-55, AD-17, AD-18): Nhật ký thao tác chỉ đọc và màn Cấu hình hệ thống."""

from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user

from app.core import audit
from app.core.enums import UserRole

LOGS = "/api/v1/staff/audit-logs"
SETTINGS = "/api/v1/staff/settings"


@pytest.mark.req("FR-38")
def test_nhat_ky_loc_theo_nguoi_va_thoi_gian_phan_trang_khong_sua_xoa(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        other = await make_user(sm, "qtv2@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s, s.begin():
            for i in range(55):
                await audit.record(
                    s, admin.id, "tariff.update", "tariff", f"t{i}", {"v": i}, {"v": i + 1}
                )
            await audit.record(
                s, other.id, "setting.updated", "system_setting", "otp_ttl_minutes", 10, 5
            )
        now = datetime.now(UTC)
        async with client_for(sm) as c:
            h = bearer(admin)
            p1 = await c.get(LOGS, params={"actor_id": str(admin.id)}, headers=h)
            p2 = await c.get(LOGS, params={"actor_id": str(admin.id), "page": 2}, headers=h)
            window = await c.get(
                LOGS,
                params={
                    "from": (now - timedelta(minutes=5)).isoformat(),
                    "to": (now + timedelta(minutes=5)).isoformat(),
                },
                headers=h,
            )
            future = await c.get(
                LOGS, params={"from": (now + timedelta(hours=1)).isoformat()}, headers=h
            )
            one = p1.json()["items"][0]["id"]
            put = await c.put(f"{LOGS}/{one}", json={}, headers=h)
            delete = await c.delete(f"{LOGS}/{one}", headers=h)
            detail = await c.get(f"{LOGS}/{one}", headers=h)
            ops_get = await c.get(LOGS, headers=bearer(ops))
        return admin, p1, p2, window, future, put, delete, detail, ops_get

    admin, p1, p2, window, future, put, delete, detail, ops_get = run_db(body)
    first = p1.json()
    assert (first["total"], len(first["items"]), first["page_size"]) == (55, 50, 50)
    assert len(p2.json()["items"]) == 5
    row = first["items"][0]
    assert row["actor_email"] == "qtv@ueh.edu.vn" and row["action"] == "tariff.update"
    assert {"old_value", "new_value", "at", "entity", "entity_id"} <= row.keys()
    assert window.json()["total"] == 56
    assert future.json()["total"] == 0
    assert put.status_code == 405 and delete.status_code == 405
    assert detail.status_code == 200 and detail.json()["id"] == row["id"]
    assert ops_get.status_code == 403


@pytest.mark.req("FR-55")
def test_cau_hinh_du_6_nhom_sua_ghi_nhat_ky_sai_o_khong_luu(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            h = bearer(admin)
            first = await c.get(SETTINGS, headers=h)
            saved = await c.put(
                SETTINGS, json={"values": {"reservation_hold_minutes": 2}}, headers=h
            )
            bad = await c.put(
                SETTINGS,
                json={
                    "values": {
                        "otp_ttl_minutes": 5,
                        "score_weight_hard_brake": -1,
                        "battery_low_pct": 10,
                    }
                },
                headers=h,
            )
            after = await c.get(SETTINGS, headers=h)
            logs = await c.get(LOGS, headers=h)
            ops_get = await c.get(SETTINGS, headers=bearer(ops))
            ops_put = await c.put(SETTINGS, json={"values": {}}, headers=bearer(ops))
        return first, saved, bad, after, logs, ops_get, ops_put

    first, saved, bad, after, logs, ops_get, ops_put = run_db(body)

    def values(res):
        return {i["key"]: i["value"] for g in res.json()["groups"] for i in g["items"]}

    groups = [g["group"] for g in first.json()["groups"]]
    assert groups == ["otp", "reservation", "login_lock", "offline", "driving_score", "speed_limit"]
    assert "battery_low_pct" not in values(first)
    hold = next(
        i
        for g in first.json()["groups"]
        for i in g["items"]
        if i["key"] == "reservation_hold_minutes"
    )
    assert (hold["value"], hold["min"], hold["max"], hold["unit"]) == (10, 1, 30, "minute")
    assert saved.status_code == 200 and values(saved)["reservation_hold_minutes"] == 2
    assert bad.status_code == 422
    wrong = {f["loc"][-1]: f["type"] for f in bad.json()["error"]["details"]["fields"]}
    assert wrong == {
        "score_weight_hard_brake": "setting_out_of_range",
        "battery_low_pct": "setting_unknown",
    }
    # Sai một ô thì không lưu ô nào, kể cả ô đúng.
    assert values(after)["otp_ttl_minutes"] == values(first)["otp_ttl_minutes"]
    items = logs.json()["items"]
    assert [(i["entity_id"], i["old_value"], i["new_value"]) for i in items] == [
        ("reservation_hold_minutes", 10, 2)
    ]
    assert ops_get.status_code == 403 and ops_put.status_code == 403
