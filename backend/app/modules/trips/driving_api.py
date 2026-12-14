"""Điểm lái và Sự kiện lái (story 10.4 gộp 10.5, 10.6; FR-52, FR-53, UC16, UC18, NT-15, NT-17,
QT-12, QT-14).

- `GET /me/trips/{id}/driving`: Người thuê xem Điểm lái, từng Sự kiện lái (loại, thời điểm, vị
  trí, điểm bị trừ) của Chuyến của mình; Chuyến của người khác 403.
- `GET /me/driving-score`: điểm trung bình 10 Chuyến gần nhất của chính mình (tóm tắt ở Lịch sử
  chuyến, hồ sơ).
- `GET /staff/trips/{id}/driving`, `GET /staff/renters/{id}/driving-score` (quyền
  `driving_score.view`): Sự kiện lái trong chi tiết Chuyến bên quản trị, điểm trung bình 10 Chuyến
  gần nhất trong hồ sơ Người thuê.

Nhập module này cũng đăng ký hook tính Điểm lái khi Chuyến đóng (`trips.scoring`).
"""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.deps import SessionDep
from app.core.enums import DrivingEventKind, DrivingEventSource
from app.core.permissions import CurrentUser, Perm, require
from app.modules.trips import scoring

me = APIRouter(prefix="/me", tags=["trips"])
staff = APIRouter(prefix="/staff", tags=["trips"])
Owner = Annotated[CurrentUser, Depends(require(Perm.TRIPS_OWN))]
ScoreViewer = Annotated[CurrentUser, Depends(require(Perm.DRIVING_SCORE_VIEW))]


class DrivingEventOut(BaseModel):
    id: uuid.UUID
    kind: DrivingEventKind
    source: DrivingEventSource = Field(description="device: thiết bị gửi; server: quá tốc độ")
    ts: datetime = Field(description="Lúc xảy ra (giờ thiết bị)")
    lon: float
    lat: float
    speed_kmh: float | None = Field(description="Quá tốc độ: tốc độ cao nhất của lần vượt")
    limit_kmh: int | None = Field(description="Quá tốc độ: giới hạn của Loại xe lúc đó")
    points: int | None = Field(
        description="Điểm bị trừ theo trọng số đã chép lên Chuyến; Chuyến chưa đóng thì null"
    )


class TripDrivingOut(BaseModel):
    trip_id: uuid.UUID
    ended: bool
    driving_score: int | None = Field(description="Có khi Chuyến đã đóng")
    score_weights: dict[str, int] | None = Field(
        description="Trọng số đã dùng, theo loại Sự kiện lái (AD-18)"
    )
    counts: dict[str, int] = Field(description="Số Sự kiện lái theo loại")
    events: list[DrivingEventOut] = Field(description="Theo thời gian, để đánh dấu trên lộ trình")


class ScoredTripOut(BaseModel):
    trip_id: uuid.UUID
    ended_at: datetime
    driving_score: int


class RenterDrivingScoreOut(BaseModel):
    renter_id: uuid.UUID
    average: float | None = Field(description="Trung bình 10 Chuyến gần nhất; chưa có thì null")
    trips: list[ScoredTripOut] = Field(description="Các Chuyến đã tính, mới nhất trước")


def _out(v: scoring.TripDriving) -> TripDrivingOut:
    weights = v.trip.score_weights
    return TripDrivingOut(
        trip_id=v.trip.id,
        ended=v.trip.ended_at is not None,
        driving_score=v.trip.driving_score,
        score_weights=weights,
        counts=v.counts,
        events=[
            DrivingEventOut(
                id=e.id,
                kind=DrivingEventKind(e.kind),
                source=DrivingEventSource(e.source),
                ts=e.ts,
                lon=e.lon,
                lat=e.lat,
                speed_kmh=e.speed_kmh,
                limit_kmh=e.limit_kmh,
                points=weights.get(e.kind) if weights else None,
            )
            for e in v.events
        ],
    )


@me.get(
    "/trips/{trip_id}/driving",
    response_model=TripDrivingOut,
    summary="Điểm lái và Sự kiện lái của một Chuyến của mình",
)
async def my_trip_driving(trip_id: uuid.UUID, session: SessionDep, user: Owner) -> TripDrivingOut:
    return _out(await scoring.my_trip_driving(session, user.id, trip_id))


@me.get(
    "/driving-score",
    response_model=RenterDrivingScoreOut,
    summary="Điểm lái trung bình 10 Chuyến gần nhất của mình",
)
async def my_driving_score(session: SessionDep, user: Owner) -> RenterDrivingScoreOut:
    return _average(user.id, *await scoring.renter_average(session, user.id))


def _average(
    renter_id: uuid.UUID, average: float | None, trips: list[scoring.ScoredTrip]
) -> RenterDrivingScoreOut:
    return RenterDrivingScoreOut(
        renter_id=renter_id,
        average=average,
        trips=[
            ScoredTripOut(trip_id=t.trip_id, ended_at=t.ended_at, driving_score=t.driving_score)
            for t in trips
        ],
    )


@staff.get(
    "/trips/{trip_id}/driving",
    response_model=TripDrivingOut,
    summary="Điểm lái và Sự kiện lái của một Chuyến (chi tiết Chuyến bên quản trị)",
)
async def trip_driving(trip_id: uuid.UUID, session: SessionDep, _: ScoreViewer) -> TripDrivingOut:
    return _out(await scoring.trip_driving(session, trip_id))


@staff.get(
    "/renters/{renter_id}/driving-score",
    response_model=RenterDrivingScoreOut,
    summary="Điểm lái trung bình 10 Chuyến gần nhất của một Người thuê",
)
async def renter_driving_score(
    renter_id: uuid.UUID, session: SessionDep, _: ScoreViewer
) -> RenterDrivingScoreOut:
    return _average(renter_id, *await scoring.renter_average(session, renter_id))
