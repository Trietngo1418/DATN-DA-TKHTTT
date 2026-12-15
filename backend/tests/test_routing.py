"""AD-31, story 10.1: cổng tìm đường có cache, timeout 3 giây và bản giả.

Adapter thật kiểm bằng `httpx.MockTransport` (không gọi mạng); cache kiểm trên Postgres thật.
"""

import asyncio
import json
from collections.abc import Callable

import httpx
import pytest

from app.core.enums import CampusCode
from app.integrations.routing import Route
from app.integrations.routing.campus import CampusRouting
from app.integrations.routing.fake import FakeRouting
from app.integrations.routing.ors import OrsRouting
from app.modules.discovery import service
from app.seed.catalog import catalog_seed, inside

pytestmark = pytest.mark.req("FR-11")

N1 = (106.70391, 10.73879)
KTX = (106.70187, 10.73733)

_ORS_BODY = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": [[*KTX], [106.7029, 10.738], [*N1]]},
            "properties": {"summary": {"distance": 412.4, "duration": 98.6}},
        }
    ],
}


def _ors(handler: Callable[[httpx.Request], httpx.Response], **kw: float) -> OrsRouting:
    return OrsRouting(
        "https://ors.test/openrouteservice/",
        "khoa-gia",
        transport=httpx.MockTransport(handler),
        **kw,
    )


def test_ors_tra_linestring_do_dai_met_va_thoi_gian_giay() -> None:
    seen: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return httpx.Response(200, json=_ORS_BODY)

    route = asyncio.run(_ors(handler).route(KTX, N1))
    assert route == Route(line=[KTX, (106.7029, 10.738), N1], length_m=412, duration_s=99)
    req = seen[0]
    assert req.url == "https://ors.test/openrouteservice/v2/directions/cycling-regular/geojson"
    assert req.headers["Authorization"] == "khoa-gia"
    assert json.loads(req.content) == {"coordinates": [list(KTX), list(N1)]}


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(500, text="loi"),
        httpx.Response(403, json={"error": "quota"}),
        httpx.Response(200, json={"features": []}),
        httpx.Response(200, text="khong phai json"),
    ],
)
def test_ors_loi_thi_khong_co_tuyen(response: httpx.Response) -> None:
    assert asyncio.run(_ors(lambda _: response).route(KTX, N1)) is None


def test_ors_loi_mang_thi_khong_co_tuyen() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("mat mang", request=req)

    assert asyncio.run(_ors(handler).route(KTX, N1)) is None


def test_ors_qua_han_thi_khong_co_tuyen() -> None:
    class Slow(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            await asyncio.sleep(5)
            return httpx.Response(200, json=_ORS_BODY)

    ors = OrsRouting("https://ors.test", "k", timeout_s=0.05, transport=Slow())
    assert asyncio.run(ors.route(KTX, N1)) is None


def test_ors_thieu_khoa_thi_khong_goi_ra_ngoai() -> None:
    calls: list[httpx.Request] = []
    ors = OrsRouting("https://ors.test", None, transport=httpx.MockTransport(calls.append))
    assert asyncio.run(ors.route(KTX, N1)) is None
    assert calls == []


def test_ban_gia_tra_tuyen_co_dinh_va_gia_loi_duoc() -> None:
    fake = FakeRouting()
    route = asyncio.run(fake.route(KTX, N1))
    assert route is not None
    assert route.line == [KTX, (N1[0], KTX[1]), N1]
    assert 350 < route.length_m < 450
    assert route.duration_s == round(route.length_m / 4)
    assert asyncio.run(FakeRouting(fail=True).route(KTX, N1)) is None


def test_pair_key_lam_tron_5_chu_so() -> None:
    a = service.pair_key((106.703911, 10.738794), N1)
    b = service.pair_key((106.703914, 10.738786), N1)
    assert a == b == "cycling-regular:106.70391,10.73879;106.70391,10.73879"


def test_hoi_lan_hai_cung_cap_diem_doc_cache_khong_goi_ra_ngoai(run_db) -> None:
    fake = FakeRouting()

    async def ask(sm, origin=KTX):
        async with sm() as session, session.begin():
            return await service.suggested_route(session, origin, N1, port=fake)

    first = run_db(ask)
    # Lệch dưới nửa chữ số thứ năm vẫn trúng cùng ô cache.
    second = run_db(lambda sm: ask(sm, (KTX[0] + 0.000002, KTX[1] - 0.000002)))
    assert len(fake.calls) == 1
    assert first == second
    assert second.line[0] == KTX and second.line[-1] == N1


def test_dich_vu_loi_khong_ghi_cache_lan_sau_hoi_lai(run_db) -> None:
    fake = FakeRouting(fail=True)

    async def ask(sm):
        async with sm() as session, session.begin():
            return await service.suggested_route(session, KTX, N1, port=fake)

    assert run_db(ask) is None
    fake.fail = False
    assert run_db(ask) is not None
    assert len(fake.calls) == 2


def test_tuyen_mot_diem_van_luu_duoc(run_db) -> None:
    class Same:
        async def route(self, origin, destination):
            return Route(line=[origin], length_m=0, duration_s=0)

    async def ask(sm):
        async with sm() as session, session.begin():
            return await service.suggested_route(session, N1, N1, port=Same())

    assert run_db(ask) == Route(line=[N1], length_m=0, duration_s=0)

    async def again(sm):
        async with sm() as session, session.begin():
            return await service.suggested_route(session, N1, N1, port=FakeRouting(fail=True))

    cached = run_db(again)
    assert cached is not None and cached.length_m == 0


def _centers() -> dict[str, tuple[float, float]]:
    return {s.name: s.center for s in catalog_seed().stations}


def test_trong_co_so_n_di_qua_cau_khong_ra_duong_pho() -> None:
    """Ký túc xá → giảng đường chừng 0,3 km qua cầu (UJ-2), cả tuyến trong khuôn viên."""
    at, ngoai = _centers(), FakeRouting()
    r = asyncio.run(CampusRouting(ngoai).route(at["Bãi ký túc xá"], at["Bãi giảng đường"]))
    assert r is not None and ngoai.calls == []
    assert 250 < r.length_m < 330 and 100 < r.duration_s < 135
    assert r.line[0] == at["Bãi ký túc xá"] and r.line[-1] == at["Bãi giảng đường"]
    for (x1, y1), (x2, y2) in zip(r.line, r.line[1:], strict=False):
        for i in range(21):
            p = (x1 + (x2 - x1) * i / 20, y1 + (y2 - y1) * i / 20)
            assert inside(CampusCode.N, p), p


def test_xe_do_lech_bai_van_bam_duong_noi_bo() -> None:
    at, ngoai = _centers(), FakeRouting()
    x, y = at["Bãi ký túc xá"]
    r = asyncio.run(CampusRouting(ngoai).route((x + 0.00008, y - 0.00005), at["Bãi tòa N1"]))
    assert r is not None and ngoai.calls == [] and 200 < r.length_m < 330
    cung_cho = asyncio.run(CampusRouting(ngoai).route((x, y), (x, y)))
    assert cung_cho is not None and len(cung_cho.line) == 2 and cung_cho.length_m == 0


def test_ra_ngoai_co_so_n_thi_hoi_dich_vu_tim_duong() -> None:
    at, ngoai = _centers(), FakeRouting()
    port = CampusRouting(ngoai)
    for a, b in (("Bãi giảng đường", "Bãi cổng chính B"), ("Bãi cổng chính B", "Bãi cổng chính A")):
        asyncio.run(port.route(at[a], at[b]))
    assert len(ngoai.calls) == 2
