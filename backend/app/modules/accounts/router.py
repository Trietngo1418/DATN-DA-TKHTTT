"""Endpoint của accounts: `/me/*` (tài nguyên của chính người gọi)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts.schemas import PermissionsOut

me = APIRouter(prefix="/me", tags=["accounts"])


@me.get(
    "/permissions",
    response_model=PermissionsOut,
    summary="Vai trò và tập quyền của người gọi",
)
async def my_permissions(
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))],
) -> PermissionsOut:
    return PermissionsOut(role=user.role, permissions=sorted(user.permissions))
