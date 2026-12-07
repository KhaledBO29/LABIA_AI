from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request, Response

from schemas.history import HistoryEntry
from services.history import HistoryRepository

router = APIRouter(prefix="/history", tags=["history"])


@router.get("")
def list_history(
    request: Request,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[HistoryEntry]:
    with request.app.state.session_factory() as session:
        entries = HistoryRepository(session).list(limit, offset)
    response.headers["Cache-Control"] = "no-store"
    return entries


@router.delete("/{entry_id}", status_code=204)
def delete_history(entry_id: UUID, request: Request) -> None:
    with request.app.state.session_factory() as session:
        if not HistoryRepository(session).delete(entry_id):
            raise HTTPException(404, "No existe esa consulta.")
