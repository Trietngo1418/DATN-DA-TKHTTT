"""Điểm vào FastAPI. Story 1.3 thêm cấu hình, lỗi chuẩn và lifespan."""

from typing import Literal

from fastapi import APIRouter, FastAPI
from pydantic import BaseModel


class HealthOut(BaseModel):
    status: Literal["ok"]


api_v1 = APIRouter(prefix="/api/v1")


@api_v1.get("/health", response_model=HealthOut, tags=["system"])
async def health() -> HealthOut:
    return HealthOut(status="ok")


app = FastAPI(title="Hệ thống chia sẻ xe hai bánh UEH", version="0.1.0")
app.include_router(api_v1)
