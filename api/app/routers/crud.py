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


def _upstream_error(exc: httpx.HTTPError) -> HTTPException:
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        if status == 404:
            return HTTPException(status_code=404, detail="Not found.")
        if status == 409:
            return HTTPException(status_code=409, detail=f"Supabase conflict: {exc.response.text}")
        return HTTPException(status_code=502, detail=f"Supabase error: {exc.response.text}")
    return HTTPException(status_code=503, detail="Could not reach Supabase.")


def make_crud_router(prefix: str, table: str, order: str | None = None) -> APIRouter:
    router = APIRouter(prefix=f"/{prefix}", tags=[prefix])

    @router.get("")
    async def list_rows(user_id: str = Depends(get_current_user_id)):
        try:
            return await _db().select(table, user_id, order=order)
        except httpx.HTTPError as e:
            raise _upstream_error(e)

    @router.post("", status_code=201)
    async def create_row(payload: dict, user_id: str = Depends(get_current_user_id)):
        payload = dict(payload)
        payload["user_id"] = user_id
        payload.pop("id", None)
        try:
            return await _db().insert(table, payload)
        except httpx.HTTPError as e:
            raise _upstream_error(e)

    @router.patch("/{row_id}")
    async def update_row(row_id: str, patch: dict, user_id: str = Depends(get_current_user_id)):
        patch = dict(patch)
        patch.pop("user_id", None)
        patch.pop("id", None)
        try:
            return await _db().update(table, row_id, user_id, patch)
        except httpx.HTTPError as e:
            raise _upstream_error(e)

    @router.delete("/{row_id}", status_code=204)
    async def delete_row(row_id: str, user_id: str = Depends(get_current_user_id)):
        try:
            await _db().delete(table, row_id, user_id)
        except httpx.HTTPError as e:
            raise _upstream_error(e)

    return router
