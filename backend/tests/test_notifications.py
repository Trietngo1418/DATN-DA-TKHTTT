"""Story 4.10 phần thông báo (FR-20, AD-33): `notify` gộp theo khóa, chuông và đánh dấu đã đọc."""

import uuid

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select

from app.core import events
from app.core.enums import NotificationKind, UserRole
from app.modules.support import service as support
from app.modules.support.models import Notification

pytestmark = pytest.mark.req("FR-20")


def test_notify_hai_lan_cung_khoa_chi_mot_thong_bao_va_mot_su_kien(run_db) -> None:
    seen: list[events.Event] = []
    off = events.subscribe("support.*", seen.append)

    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        trip = uuid.uuid4()
        out = []
        for _ in range(2):
            async with sm() as s, s.begin():
                out.append(
                    await support.notify(
                        s, NotificationKind.TRIP_ENDED, u.id, f"trip:{trip}", {"fare": 13_800}
                    )
                )
        async with sm() as s:
            n = (await s.execute(select(func.count()).select_from(Notification))).scalar_one()
        return u, out, n

    try:
        u, (first, second), n = run_db(body)
    finally:
        off()
    assert first is not None and second is None and n == 1
    assert len(seen) == 1
    ev = seen[0]
    assert ev.name == "support.notification_created" and ev.renter_id == u.id
    assert ev.data.kind == NotificationKind.TRIP_ENDED and ev.data.unread == 1


def test_notify_trong_giao_dich_rollback_thi_khong_co_gi(run_db) -> None:
    seen: list[events.Event] = []
    off = events.subscribe("support.*", seen.append)

    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        try:
            async with sm() as s, s.begin():
                await support.notify(s, NotificationKind.BALANCE_LOW, u.id, "low:1")
                raise RuntimeError("hủy")
        except RuntimeError:
            pass
        async with sm() as s:
            return (await s.execute(select(func.count()).select_from(Notification))).scalar_one()

    try:
        assert run_db(body) == 0
    finally:
        off()
    assert seen == []


def test_chuong_hai_chua_doc_mo_mot_con_mot_va_khong_doc_duoc_cua_nguoi_khac(run_db) -> None:
    async def body(sm):
        me = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            await support.notify(s, NotificationKind.TRIP_ENDED, me.id, "trip:a", {"code": "N-05"})
            await support.notify(s, NotificationKind.BALANCE_LOW, me.id, "low:b", {"balance": 0})
            theirs = await support.notify(s, NotificationKind.TRIP_ENDED, other.id, "trip:c")
        async with client_for(sm) as c:
            lst = (await c.get("/api/v1/me/notifications", headers=bearer(me))).json()
            first = lst["items"][0]["id"]
            r = await c.post(f"/api/v1/me/notifications/{first}/read", headers=bearer(me))
            again = await c.post(f"/api/v1/me/notifications/{first}/read", headers=bearer(me))
            forbidden = await c.post(
                f"/api/v1/me/notifications/{theirs.id}/read", headers=bearer(me)
            )
            missing = await c.post(
                f"/api/v1/me/notifications/{uuid.uuid4()}/read", headers=bearer(me)
            )
            after = (await c.get("/api/v1/me/notifications", headers=bearer(me))).json()
        return lst, r, again, forbidden, missing, after

    lst, r, again, forbidden, missing, after = run_db(body)
    assert lst["unread"] == 2 and len(lst["items"]) == 2
    # Mới nhất trước.
    assert [i["kind"] for i in lst["items"]] == ["balance_low", "trip_ended"]
    assert r.status_code == 200 and r.json()["unread"] == 1
    assert r.json()["notification"]["read_at"] is not None
    assert again.json()["unread"] == 1
    assert forbidden.status_code == 403 and missing.status_code == 404
    assert after["unread"] == 1


def test_nhan_vien_khong_co_chuong_nguoi_thue(run_db) -> None:
    async def body(sm):
        op = await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR)
        async with client_for(sm) as c:
            return await c.get("/api/v1/me/notifications", headers=bearer(op))

    assert run_db(body).status_code == 403
