"""Story 6.5, màn QT-28 (FR-38): bộ lọc của Nhật ký thao tác theo người và loại đối tượng."""

import pytest
from authutil import bearer, client_for, make_user

from app.core import audit
from app.core.enums import UserRole

LOGS = "/api/v1/staff/audit-logs"
FACETS = "/api/v1/staff/audit-facets"


@pytest.mark.req("FR-38", "NFR-10")
def test_bo_loc_nguoi_va_doi_tuong_loc_dung_dong(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "thao@ueh.edu.vn", UserRole.ADMIN)
        other = await make_user(sm, "an@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "hung@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s, s.begin():
            await audit.record(s, admin.id, "tariff.create", "tariff", "t1", None, {"per_km": 1})
            await audit.record(s, admin.id, "setting.updated", "system_setting", "otp", 10, 5)
            await audit.record(s, other.id, "tariff.update", "tariff", "t1", {"x": 1}, {"x": 2})
            await audit.record(s, None, "setting.updated", "system_setting", "otp", 5, 6)
        async with client_for(sm) as c:
            h = bearer(admin)
            facets = await c.get(FACETS, headers=h)
            tariffs = await c.get(LOGS, params={"entity": "tariff"}, headers=h)
            mine = await c.get(
                LOGS, params={"entity": "tariff", "actor_id": str(admin.id)}, headers=h
            )
            ops_facets = await c.get(FACETS, headers=bearer(ops))
            anon = await c.get(FACETS)
        return admin, other, facets, tariffs, mine, ops_facets, anon

    admin, other, facets, tariffs, mine, ops_facets, anon = run_db(body)
    assert facets.status_code == 200
    got = facets.json()
    # Người xếp theo email; dòng do hệ thống tự làm (actor null) không thành một người.
    assert [a["email"] for a in got["actors"]] == ["an@ueh.edu.vn", "thao@ueh.edu.vn"]
    assert [a["id"] for a in got["actors"]] == [str(other.id), str(admin.id)]
    assert got["entities"] == ["system_setting", "tariff"]
    assert tariffs.json()["total"] == 2
    rows = mine.json()["items"]
    assert [(r["action"], r["actor_email"]) for r in rows] == [("tariff.create", "thao@ueh.edu.vn")]
    assert rows[0]["old_value"] is None and rows[0]["new_value"] == {"per_km": 1}
    assert ops_facets.status_code == 403 and anon.status_code == 401
