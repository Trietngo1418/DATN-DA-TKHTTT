"""Bảng điều khiển Trình giả lập (công cụ demo, AD-30): gửi kịch bản cho một Xe ảo, xem Trình
giả lập còn sống. Backend kiểm rồi publish `sim/control/<kịch bản>`; không ghi CSDL."""

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.deps import SessionDep
from app.core.enums import AlertKind, CampusCode, VehicleStatus, VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.simcontrol import drive, service
from app.modules.simcontrol.npc_router import router as npc_router
from app.modules.simcontrol.service import Scenario

staff = APIRouter(
    prefix="/staff/sim",
    tags=["simcontrol"],
    dependencies=[Depends(require(Perm.SIMULATOR_CONTROL))],
)
staff.include_router(npc_router)  # khách mô phỏng: /staff/sim/npc
# Người thuê tự lái Xe ảo của Chuyến đang mở (22/12); Xe lấy từ Chuyến nên không gửi mã Xe lên.
renter = APIRouter(prefix="/me/trips/current/drive", tags=["trips"])


class ScenarioIn(BaseModel):
    vehicle_code: str = Field(min_length=1, max_length=16, examples=["N-05"])
    scenario: Scenario
    route: str | None = Field(
        default=None,
        max_length=64,
        description="Kịch bản route: tên tuyến lưu sẵn; bỏ trống thì chọn tuyến gần Xe",
    )
    to_station: str | None = Field(
        default=None,
        max_length=64,
        description="Kịch bản route: tên Bãi muốn chạy tới (thay cho `route`), Xe tự chọn tuyến",
        examples=["Bãi tòa N1"],
    )
    pace: int | None = Field(
        default=None,
        ge=1,
        le=service.PACE_FAST,
        description="Kịch bản pace: hệ số tua nhanh, 1 là chạy thường, mặc định 10",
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
        if self.scenario == Scenario.ROUTE and self.to_station:
            return {"to": self.to_station}
        if self.scenario == Scenario.PACE:
            return {"factor": self.pace or service.PACE_FAST}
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


# --- Tuyến lưu sẵn cho kịch bản `route` (màn QT-30, story 5.12) ---------------------------------


class SimRouteOut(BaseModel):
    name: str = Field(examples=["n-n1-n2"])
    campus: str = Field(description="Mã Cơ sở; `*` là tuyến liên cơ sở")
    from_station: str
    from_campus: str = Field(description="Cơ sở của Bãi xuất phát")
    to_station: str
    types: list[str] = Field(description="Loại xe được chạy tuyến này")
    length_m: int


@staff.get(
    "/routes",
    response_model=list[SimRouteOut],
    summary="Tuyến lưu sẵn của Xe ảo (tham số `route` của kịch bản chạy theo tuyến)",
)
async def sim_route_list() -> list[SimRouteOut]:
    return [
        SimRouteOut(
            name=r.name,
            campus=r.campus,
            from_station=r.from_station,
            from_campus=r.from_campus,
            to_station=r.to_station,
            types=list(r.types),
            length_m=r.length_m,
        )
        for r in service.sim_route_list()
    ]


# --- Xe ảo cho màn giả lập một chạm ---------------------------------------------------------------


class SimVehicleOut(BaseModel):
    id: uuid.UUID
    code: str = Field(examples=["N-08"])
    vehicle_type: VehicleType
    campus: CampusCode = Field(description="Cơ sở gần chỗ Xe đang đứng")
    status: VehicleStatus
    battery_pct: int | None = Field(description="Xe đạp không có pin: null")
    speed_kmh: float | None = Field(description="Tốc độ trong bản tin gần nhất")
    station_name: str | None = Field(
        description="Bãi Xe đang đứng (theo vị trí gần nhất); null khi ngoài mọi bãi"
    )
    in_trip: bool
    trip_started_at: datetime | None = Field(description="Lúc Chuyến đang mở bắt đầu")
    destination: str | None = Field(
        description="Bãi đích của Chuyến đang mở; null khi không có Chuyến hoặc chưa chọn"
    )
    active: list[str] = Field(description="Kịch bản đang có hiệu lực (theo `sim/status`)")
    pace: int = Field(description="Hệ số tua nhanh, 1 là chạy thường")


@staff.get(
    "/vehicles",
    response_model=list[SimVehicleOut],
    summary="Xe ảo cho màn giả lập: Xe đang có Chuyến trước, kèm bãi đích và kịch bản đang chạy",
)
async def sim_vehicle_list(session: SessionDep) -> list[SimVehicleOut]:
    rows = await service.sim_vehicles(session)
    return [
        SimVehicleOut(
            id=r.id,
            code=r.code,
            vehicle_type=VehicleType(r.vehicle_type),
            campus=CampusCode(r.campus),
            status=VehicleStatus(r.status),
            battery_pct=r.battery_pct,
            speed_kmh=r.speed_kmh,
            station_name=r.station_name,
            in_trip=r.in_trip,
            trip_started_at=r.trip_started_at,
            destination=r.destination,
            active=r.active,
            pace=r.pace,
        )
        for r in rows
    ]


# --- Lái thử (màn lái của quản trị, 21/12) --------------------------------------------------------

DriveEvent = Literal["hard_brake", "hard_accel", "fall"]
DriveBlocked = Literal["DRIVE_MAINTENANCE", "DRIVE_TRIP_OTHER"]
Driver = Annotated[CurrentUser, Depends(require(Perm.RENT))]
SESSION_ID = Field(
    min_length=8,
    max_length=64,
    description="Mã phiên lái do trình duyệt tạo khi bắt đầu lái; cùng Xe chỉ một phiên một lúc",
)


class WalkerPose(BaseModel):
    """Người lái đã xuống xe, đang đi bộ quanh xe."""

    lon: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-90, le=90)
    heading: float = Field(ge=0, le=360, description="Hướng nhìn, độ theo chiều kim đồng hồ từ bắc")


class DriveFrameIn(BaseModel):
    session_id: str = SESSION_ID
    lon: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-90, le=90)
    heading: float = Field(
        ge=0, le=360, description="Hướng đầu xe, độ theo chiều kim đồng hồ từ bắc"
    )
    speed_kmh: float = Field(ge=0, le=60)
    ax: float = Field(ge=-30, le=30, description="Gia tốc dọc (m/s²), âm là giảm tốc")
    ay: float = Field(ge=-30, le=30, description="Gia tốc ngang (m/s²)")
    tilt_deg: float = Field(ge=0, le=90, description="Góc nghiêng so với phương thẳng đứng")
    events: list[DriveEvent] = Field(
        default_factory=list,
        max_length=3,
        description="Sự kiện cảm biến phát hiện trong khung này (mỗi loại tối đa một lần)",
    )
    event_ids: list[Annotated[str, Field(max_length=40)]] = Field(
        default_factory=list,
        max_length=3,
        description="Mã từng sự kiện, cùng thứ tự: khung gửi lại không tính hai lần",
    )
    walker: WalkerPose | None = None
    waves: int = Field(default=0, ge=0, le=100_000, description="Số lần đã vẫy tay trong phiên")


class OtherDriverOut(BaseModel):
    """Một người khác đang lái ở Cơ sở N, chỉ có mã Xe."""

    vehicle_code: str
    vehicle_type: VehicleType
    lon: float
    lat: float
    heading: float
    speed_kmh: float
    tilt_deg: float
    walker: WalkerPose | None = None
    waves: int
    age_ms: int = Field(description="Tư thế này máy chủ nhận cách đây bao lâu")
    away: bool = Field(False, description="Người lái đã rời màn, chỉ còn chiếc xe đứng đó")


class DriveAckOut(BaseModel):
    accepted: bool = Field(
        description="Khung lái: False khi khung bị bỏ (quá sát khung trước, vị trí nhảy quá xa)"
    )
    others: list[OtherDriverOut] = Field(
        default_factory=list, description="Những người khác đang lái, để vẽ trong cảnh 3D"
    )


class DriveSessionIn(BaseModel):
    session_id: str = SESSION_ID


class DriveTripOut(BaseModel):
    id: uuid.UUID
    started_at: datetime
    driving_score: int = Field(description="Điểm lái tạm tính tới lúc này, trọng số hiện hành")
    counts: dict[str, int] = Field(description="Số Sự kiện lái theo loại trong Chuyến")


class DriveInfoOut(BaseModel):
    code: str
    status: VehicleStatus
    battery_pct: int
    lock: str | None
    lon: float | None
    lat: float | None
    in_area: bool = Field(description="Xe đang ở Cơ sở N (lái thử chỉ ở Cơ sở N)")
    zone: list[list[tuple[float, float]]] = Field(
        description="Biên Vùng hoạt động của scooter, từng mảnh [lon, lat]: màn lái nhắc ngay khi "
        "xe ra ngoài và chỉ đường quay lại"
    )
    speed_limit_kmh: int = Field(description="Giới hạn tốc độ scooter điện (cấu hình)")
    hard_brake_ms2: float = Field(description="Ngưỡng phanh gấp, gia tốc dọc âm (m/s²)")
    hard_accel_ms2: float = Field(description="Ngưỡng tăng tốc gấp (m/s²)")
    fall_tilt_deg: float = Field(description="Góc nghiêng mô hình bất thường coi là đổ")
    weights: dict[str, int] = Field(description="Điểm trừ mỗi lần: phanh gấp, tăng tốc gấp, đổ")
    trip: DriveTripOut | None = Field(description="Chuyến đang mở trên Xe")
    open_alerts: list[AlertKind] = Field(description="Loại Cảnh báo chưa xử lý của Xe")
    driving: bool = Field(description="Trình giả lập đang nhận khung lái cho Xe")
    blocked: DriveBlocked | None = Field(
        description="Lý do không lái được: Xe bảo trì, Xe trong Chuyến của người thuê khác"
    )


@renter.get(
    "",
    response_model=DriveInfoOut,
    summary="Lái xe của Chuyến đang mở: ngưỡng, điểm trừ, Điểm lái, lý do không lái được",
)
async def drive_info(session: SessionDep, user: Driver) -> DriveInfoOut:
    i = await drive.info(session, await drive.my_vehicle(session, user.id), user.id)
    return DriveInfoOut(
        code=i.code,
        status=VehicleStatus(i.status),
        battery_pct=i.battery_pct,
        lock=i.lock,
        lon=i.lon,
        lat=i.lat,
        in_area=i.in_area,
        zone=i.zone,
        speed_limit_kmh=i.speed_limit_kmh,
        hard_brake_ms2=i.hard_brake_ms2,
        hard_accel_ms2=i.hard_accel_ms2,
        fall_tilt_deg=i.fall_tilt_deg,
        weights=i.weights,
        trip=(
            DriveTripOut(
                id=i.trip.id,
                started_at=i.trip.started_at,
                driving_score=i.trip.score,
                counts=i.trip.counts,
            )
            if i.trip
            else None
        ),
        open_alerts=[AlertKind(k) for k in i.open_alerts],
        driving=i.driving,
        blocked=i.blocked,  # type: ignore[arg-type]
    )


def _other(o: drive.Other) -> OtherDriverOut:
    p = o.pose
    return OtherDriverOut(
        vehicle_code=o.code,
        vehicle_type=VehicleType(o.vehicle_type),
        lon=p.lon,
        lat=p.lat,
        heading=p.heading,
        speed_kmh=p.speed_kmh,
        tilt_deg=p.tilt_deg,
        walker=WalkerPose(lon=p.walker[0], lat=p.walker[1], heading=p.walker[2])
        if p.walker
        else None,
        waves=p.waves,
        age_ms=o.age_ms,
        away=o.away,
    )


@renter.post(
    "/start",
    response_model=DriveAckOut,
    status_code=202,
    summary="Mở màn lái: Xe ảo đứng tại chỗ chờ người lái, thôi tự chạy",
)
async def drive_start(body: DriveSessionIn, session: SessionDep, user: Driver) -> DriveAckOut:
    await drive.hold(session, await drive.my_vehicle(session, user.id), user.id, body.session_id)
    return DriveAckOut(accepted=True)


@renter.post(
    "",
    response_model=DriveAckOut,
    status_code=202,
    summary="Một khung lái: Xe ảo gửi bản tin như cảm biến đọc được",
)
async def drive_frame(body: DriveFrameIn, session: SessionDep, user: Driver) -> DriveAckOut:
    code = await drive.my_vehicle(session, user.id)
    w = body.walker
    ok = await drive.send_frame(
        session,
        code,
        drive.Frame(
            lon=body.lon,
            lat=body.lat,
            heading=body.heading,
            speed_kmh=body.speed_kmh,
            ax=body.ax,
            ay=body.ay,
            tilt_deg=body.tilt_deg,
            events=tuple(dict.fromkeys(body.events)),
            event_ids=tuple(body.event_ids),
            walker=(w.lon, w.lat, w.heading) if w else None,
            waves=body.waves,
        ),
        user.id,
        body.session_id,
    )
    return DriveAckOut(accepted=ok, others=[_other(o) for o in await drive.others(session, code)])


@renter.post(
    "/end",
    response_model=DriveAckOut,
    status_code=202,
    summary="Thôi lái: Xe ảo đứng yên tại chỗ",
)
async def drive_end(body: DriveSessionIn, session: SessionDep, user: Driver) -> DriveAckOut:
    await drive.end(session, await drive.my_vehicle(session, user.id), user.id, body.session_id)
    return DriveAckOut(accepted=True)
