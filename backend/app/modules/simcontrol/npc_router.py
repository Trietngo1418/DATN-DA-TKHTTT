"""Endpoint của lượt chạy khách mô phỏng (`/staff/sim/npc`). Quyền kế thừa từ router simcontrol."""

import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import SessionDep
from app.modules.simcontrol import npc, service
from app.modules.simcontrol import npc_model as model
from app.modules.simcontrol.npc import NpcEventKind, NpcState, RunStatus
from app.modules.simcontrol.npc_model import NpcScenario

router = APIRouter(prefix="/npc")


class NpcSourceOut(BaseModel):
    what: str
    source: str
    url: str | None
    assumed: bool = Field(description="Giả định của nhóm, không có số đo để dẫn")


class NpcScenarioOut(BaseModel):
    code: NpcScenario
    label: str
    start: str = Field(examples=["06:30"])
    end: str = Field(examples=["07:30"])
    minutes: int = Field(description="Số phút thật khi chạy nhanh ×10")
    people: float = Field(description="Số khách đến dự kiến; 0 khi `endless`")
    endless: bool = Field(description="Không có khung giờ, chạy tới khi bấm dừng")
    riding: list[int] = Field(description="Khoảng số người đang đi cùng lúc, chỉ có khi `endless`")
    sources: list[NpcSourceOut]


class NpcRunIn(BaseModel):
    scenario: NpcScenario
    pace: Literal[1, 10] = Field(default=10, description="1 là đúng giờ thật, 10 là tua nhanh")
    seed: int | None = Field(
        default=None, ge=0, le=2_147_483_647, description="Cùng số thì cùng những khách đó"
    )
    hold_back: int = Field(
        default=1, ge=0, le=3, description="Số Xe mỗi loại ở mỗi Bãi chừa cho Người thuê thật"
    )


class NpcCountersOut(BaseModel):
    arrived: int = Field(description="Luôn bằng lost + failed + active + done")
    served: int
    walked: int
    lost: int
    failed: int = Field(description="Lỗi kỹ thuật, không phải khách bỏ đi")
    active: int
    done: int


class NpcExpectedOut(BaseModel):
    total: float = Field(description="Cả khung giờ")
    now: float = Field(description="Tới phút `minute`")
    low: int = Field(description="Cận dưới dải Poisson 95% tại `minute`")
    high: int


class NpcLostRangeOut(BaseModel):
    low: int
    high: int


class NpcStationOut(BaseModel):
    station_id: uuid.UUID
    station_name: str
    arrived: int
    served: int = Field(description="Lấy được Xe ngay tại bãi này")
    walked_away: int
    lost: int
    available: int = Field(description="Xe sẵn sàng đang đỗ lúc này")


class NpcCurvePointOut(BaseModel):
    t: float = Field(description="Phút của kịch bản, từ đầu khung giờ")
    expected: float
    low: int
    high: int
    actual: int | None = Field(description="null khi chưa tới")


class NpcEventOut(BaseModel):
    id: int
    at: str = Field(examples=["06:48"], description="Giờ của kịch bản")
    kind: NpcEventKind
    renter: str | None = Field(examples=["Khách mô phỏng 012"])
    station_id: uuid.UUID
    station_name: str
    to_station_id: uuid.UUID | None
    to_station_name: str | None
    vehicle_id: uuid.UUID | None
    vehicle_code: str | None
    trip_id: uuid.UUID | None


class NpcRunOut(BaseModel):
    status: RunStatus
    interrupted: bool = Field(
        default=False, description="Lượt trước bị ngắt vì api khởi động lại, đang đưa xe về bãi"
    )
    scenario: NpcScenario | None = None
    endless: bool = Field(default=False, description="Chạy tới khi bấm dừng")
    label: str | None = None
    pace: int = 10
    seed: int | None = None
    hold_back: int | None = None
    start: str | None = None
    end: str | None = None
    clock: str | None = Field(default=None, description="Giờ của kịch bản lúc này")
    skipping: bool = Field(default=False, description="Đang vắng khách, đồng hồ được tua nhanh hơn")
    trips_left: int = Field(
        default=0, description="Chuyến khách mô phỏng còn lưu, kể cả của những lượt trước"
    )
    minute: float = 0.0
    total_minutes: float = 0.0
    counters: NpcCountersOut
    expected: NpcExpectedOut
    expected_lost: NpcLostRangeOut | None = Field(
        default=None, description="Khoảng 95% của 30 lượt chạy khô từ đội xe lúc bắt đầu"
    )
    stations: list[NpcStationOut] = []
    curve: list[NpcCurvePointOut] = []
    events: list[NpcEventOut] = Field(default=[], description="Mới nhất trước, tối đa 30")


class NpcCleanupOut(BaseModel):
    removed: int = Field(description="Số Chuyến mô phỏng đã xóa")


def _hhmm(hour: float) -> str:
    # Giờ khách đến là số thực: cộng một chút để 7,5 không thành 07:29.
    m = int(hour * 60 + 1e-6)
    return f"{m // 60 % 24:02d}:{m % 60:02d}"


def _counters(run: npc.Run | None) -> NpcCountersOut:
    if run is None:
        return NpcCountersOut(arrived=0, served=0, walked=0, lost=0, failed=0, active=0, done=0)
    lost, failed, done = (run.count(s) for s in (NpcState.LOST, NpcState.FAILED, NpcState.DONE))
    return NpcCountersOut(
        arrived=run.arrived,
        served=run.served,
        walked=run.walked,
        lost=lost,
        failed=failed,
        active=run.arrived - lost - failed - done + run.pending_adopted(),
        done=done,
    )


async def _state(run: npc.Run | None, session: SessionDep) -> NpcRunOut:
    if run is None:
        return NpcRunOut(
            status=RunStatus.IDLE,
            counters=_counters(None),
            expected=NpcExpectedOut(total=0, now=0, low=0, high=0),
            trips_left=await npc.trips_left(session),
        )
    free = await npc.available(session)
    out = NpcRunOut(
        status=run.status,
        interrupted=run.interrupted,
        skipping=run.skipping,
        pace=run.pace,
        counters=_counters(run),
        expected=NpcExpectedOut(total=0, now=0, low=0, high=0),
        trips_left=await npc.trips_left(session),
    )
    if run.code is None or run.spec is None:
        return out
    t, spec = run.t(), run.spec
    out.endless = run.endless
    seen_until = min(t, run.until)  # sau mốc này không nhận khách nữa
    exp = model.expected(run.code)
    now = model.arrived_range(exp.at(seen_until))
    out.scenario, out.label = run.code, spec.label
    out.seed, out.hold_back = run.seed, run.hold_back
    out.start, out.clock = _hhmm(run.start), _hhmm(t)
    out.end = None if run.endless else _hhmm(spec.end)
    out.minute, out.total_minutes = round((t - run.start) * 60, 1), spec.minutes
    out.expected = NpcExpectedOut(
        total=round(exp.total, 1), now=now.mean, low=now.low, high=now.high
    )
    if run.expected_lost is not None:
        out.expected_lost = NpcLostRangeOut(low=run.expected_lost.low, high=run.expected_lost.high)
    out.stations = [
        NpcStationOut(
            station_id=s.id,
            station_name=s.name,
            arrived=n.arrived,
            served=n.served,
            walked_away=n.walked_away,
            lost=n.lost,
            available=free.get(s.id, 0),
        )
        for s, n in ((s, run.tally[s.name]) for s in run.stations.values())
    ]
    seen = (seen_until - spec.start) * 60 + 1e-6
    points = () if run.endless else model.curve(run.code)
    out.curve = [
        NpcCurvePointOut(
            t=p.t,
            expected=p.expected,
            low=p.low,
            high=p.high,
            actual=sum((a - spec.start) * 60 <= p.t for a in run.arrived_at)
            if p.t <= seen
            else None,
        )
        for p in points
    ]

    def ref(name: str | None) -> uuid.UUID | None:
        return run.stations[name].id if name else None

    out.events = [
        NpcEventOut(
            id=e.id,
            at=_hhmm(e.at),
            kind=e.kind,
            renter=e.renter,
            station_id=run.stations[e.station].id,
            station_name=e.station,
            to_station_id=ref(e.to_station),
            to_station_name=e.to_station,
            vehicle_id=e.vehicle_id,
            vehicle_code=e.vehicle_code,
            trip_id=e.trip_id,
        )
        for e in reversed(run.events)
    ]
    return out


@router.get(
    "/scenarios",
    response_model=list[NpcScenarioOut],
    summary="Kịch bản khách mô phỏng: khung giờ, số khách dự kiến, nguồn của từng con số",
)
def npc_scenarios() -> list[NpcScenarioOut]:
    # Hàm thường, FastAPI chạy ở luồng phụ: lần đầu sinh lịch sử mất vài phần mười giây.
    return [
        NpcScenarioOut(
            code=s.code,
            label=s.label,
            start=_hhmm(s.start),
            end=_hhmm(s.end),
            minutes=round(s.minutes / service.PACE_FAST),
            people=round(model.expected(s.code).total, 1),
            endless=s.endless,
            riding=[model.STEADY_LOW, model.STEADY_HIGH] if s.endless else [],
            sources=[
                NpcSourceOut(what=n.what, source=n.source, url=n.url, assumed=n.assumed)
                for n in s.sources
            ],
        )
        for s in model.SCENARIOS.values()
    ]


@router.post(
    "/runs",
    response_model=NpcRunOut,
    status_code=202,
    summary="Chạy một kịch bản khách mô phỏng; đang có lượt chạy thì 409",
)
async def start_npc_run(body: NpcRunIn, session: SessionDep) -> NpcRunOut:
    run = await npc.start(body.scenario, pace=body.pace, seed=body.seed, hold_back=body.hold_back)
    return await _state(run, session)


@router.get(
    "/runs/current",
    response_model=NpcRunOut,
    summary="Lượt chạy hiện tại hoặc vừa xong: số đếm, từng bãi, đường khách đến, sự kiện mới",
)
async def current_npc_run(session: SessionDep) -> NpcRunOut:
    return await _state(npc.current(), session)


@router.post(
    "/runs/current/stop",
    response_model=NpcRunOut,
    summary="Thôi nhận khách mới; khách đang đi vẫn đi hết Chuyến",
)
async def stop_npc_run(session: SessionDep) -> NpcRunOut:
    return await _state(npc.stop(), session)


@router.delete(
    "/trips",
    response_model=NpcCleanupOut,
    summary="Xóa mọi Chuyến của khách mô phỏng; đang có lượt chạy thì 409",
)
async def delete_npc_trips(session: SessionDep) -> NpcCleanupOut:
    return NpcCleanupOut(removed=await npc.cleanup(session))
