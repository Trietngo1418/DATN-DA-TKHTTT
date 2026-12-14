"""Bảng điều khiển Trình giả lập (công cụ demo, AD-30): gửi kịch bản cho một Xe ảo, xem Trình
giả lập còn sống. Backend kiểm rồi publish `sim/control/<kịch bản>`; không ghi CSDL."""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import SessionDep
from app.modules.simcontrol import service
from app.modules.simcontrol.service import Scenario

# TODO(gộp story 2.1): gắn `dependencies=[Depends(require_role(admin))]` cho router này; token
# Nhân viên vận hành phải nhận 403. Chưa gắn vì nhóm Đăng nhập làm song song.
staff = APIRouter(prefix="/staff/sim", tags=["simcontrol"])


class ScenarioIn(BaseModel):
    vehicle_code: str = Field(min_length=1, max_length=16, examples=["N-05"])
    scenario: Scenario
    route: str | None = Field(
        default=None,
        max_length=64,
        description="Kịch bản route: tên tuyến lưu sẵn; bỏ trống thì chọn tuyến gần Xe",
    )
    battery_pct: int | None = Field(
        default=None, ge=0, le=100, description="Kịch bản battery_drop: mức pin mới, mặc định 15"
    )
    seconds: int | None = Field(
        default=None,
        ge=5,
        le=3600,
        description="Kịch bản disconnect: số giây ngắt, mặc định 120",
    )

    def params(self) -> dict[str, Any]:
        if self.scenario == Scenario.ROUTE and self.route:
            return {"route": self.route}
        if self.scenario == Scenario.BATTERY_DROP and self.battery_pct is not None:
            return {"battery_pct": self.battery_pct}
        if self.scenario == Scenario.DISCONNECT and self.seconds is not None:
            return {"seconds": self.seconds}
        return {}


class ScenarioOut(BaseModel):
    id: uuid.UUID
    scenario: Scenario
    vehicle_code: str
    topic: str = Field(examples=["sim/control/hard_brake"])
    params: dict[str, Any]


class SimStatusOut(BaseModel):
    online: bool = Field(description="Trình giả lập báo sống trong 30 giây gần nhất")
    mqtt_connected: bool
    last_seen_at: datetime | None
    vehicles: int = Field(description="Số Xe ảo Trình giả lập đang chạy")
    connected: int = Field(description="Số Xe ảo đang nối broker")
    moving: int
    active: dict[str, list[str]] = Field(
        description="Kịch bản đang có hiệu lực theo mã xe (disconnect, fall, route, ...)"
    )


@staff.post(
    "/scenarios",
    response_model=ScenarioOut,
    status_code=202,
    summary="Gửi một kịch bản cho một Xe ảo",
)
async def send_scenario(body: ScenarioIn, session: SessionDep) -> ScenarioOut:
    sent = await service.send_scenario(session, body.scenario, body.vehicle_code, body.params())
    return ScenarioOut(
        id=sent.id,
        scenario=sent.scenario,
        vehicle_code=sent.vehicle_code,
        topic=sent.topic,
        params=sent.params,
    )


@staff.get("/status", response_model=SimStatusOut, summary="Trình giả lập còn sống không")
async def sim_status() -> SimStatusOut:
    st = service.current_status()
    return SimStatusOut(
        online=st.online,
        mqtt_connected=st.mqtt_connected,
        last_seen_at=st.last_seen_at,
        vehicles=st.vehicles,
        connected=st.connected,
        moving=st.moving,
        active=st.active,
    )
