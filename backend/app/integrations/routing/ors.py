"""Adapter thật: OpenRouteService directions, trả GeoJSON.

Host đặt ở `.env` (`ROUTING_BASE_URL`, mặc định host mới của HeiGIT vì host cũ
`api.openrouteservice.org` ngừng từ 11/2026). Mọi lỗi (mạng, HTTP, quá 3 giây, dữ liệu lạ)
đều thành `None` và ghi một dòng log cảnh báo, không ném ra ngoài.
"""

import asyncio
import logging

import httpx

from app.integrations.routing import Point, Route

PROFILE = "cycling-regular"
TIMEOUT_S = 3.0

log = logging.getLogger(__name__)


class OrsRouting:
    def __init__(
        self,
        base_url: str,
        api_key: str | None,
        *,
        timeout_s: float = TIMEOUT_S,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._url = f"{base_url.rstrip('/')}/v2/directions/{PROFILE}/geojson"
        self._key = api_key or ""
        self._timeout_s = timeout_s
        self._transport = transport

    async def route(self, origin: Point, destination: Point) -> Route | None:
        if not self._key:
            log.warning("routing: thiếu ORS_API_KEY, không gọi OpenRouteService")
            return None
        body = {"coordinates": [list(origin), list(destination)]}
        try:
            # Hạn 3 giây cho cả lượt gọi (kết nối + chờ + đọc), không phải cho từng bước.
            async with asyncio.timeout(self._timeout_s):
                async with httpx.AsyncClient(transport=self._transport) as client:
                    res = await client.post(
                        self._url, json=body, headers={"Authorization": self._key}
                    )
            res.raise_for_status()
            feature = res.json()["features"][0]
            coords = feature["geometry"]["coordinates"]
            summary = feature["properties"].get("summary", {})
            line = [(float(c[0]), float(c[1])) for c in coords]
            if not line:
                raise ValueError("tuyến rỗng")
            return Route(
                line=line,
                length_m=round(float(summary.get("distance", 0))),
                duration_s=round(float(summary.get("duration", 0))),
            )
        except TimeoutError:
            log.warning("routing: OpenRouteService quá %.0f giây", self._timeout_s)
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
            log.warning("routing: OpenRouteService lỗi: %s", type(exc).__name__)
        return None
