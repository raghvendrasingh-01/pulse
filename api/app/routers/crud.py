from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
import httpx

from app.auth import get_current_user_id
from app.supabase import Supabase, SupabaseUnavailable


def _db() -> Supabase:
    try:
        return Supabase()
    except SupabaseUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e))


def make_crud_router(prefix: str, table: str, order: str | None = None) -> APIRouter:
    router = APIRouter(prefix=f"/{prefix}", tags=[prefix])

    @router.get("")
    async def list_rows(user_id: str = Depends(get_current_user_id)):
        try:
            return await _db().select(table, user_id, order=order)
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=502, detail=f"Supabase error: {e.response.text}")

    @router.post("", status_code=201)
    async def create_row(payload: dict, user_id: str = Depends(get_current_user_id)):
        payload["user_id"] = user_id
        try:
            return await _db().insert(table, payload)
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=502, detail=f"Supabase error: {e.response.text}")

    @router.patch("/{row_id}")
    async def update_row(row_id: str, patch: dict, user_id: str = Depends(get_current_user_id)):
        patch.pop("user_id", None)
        try:
            return await _db().update(table, row_id, user_id, patch)
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=502, detail=f"Supabase error: {e.response.text}")

    @router.delete("/{row_id}", status_code=204)
    async def delete_row(row_id: str, user_id: str = Depends(get_current_user_id)):
        try:
            await _db().delete(table, row_id, user_id)
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=502, detail=f"Supabase error: {e.response.text}")

    return router
