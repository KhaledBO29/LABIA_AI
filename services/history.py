from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from models.history import AnalysisRecord
from schemas.analysis import AnalysisRequest, AnalysisResponse
from schemas.history import HistoryEntry


class HistoryRepository:
    def __init__(self, session: Session):
        self.session = session

    def save(self, request: AnalysisRequest, result: AnalysisResponse) -> None:
        record = AnalysisRecord(
            id=uuid4(),
            created_at=datetime.now(UTC),
            **request.model_dump(mode="json", include={"mode", "intensity", "text"}),
            result=result.model_dump(mode="json"),
        )
        self.session.add(record)
        self.session.commit()

    def list(self, limit: int, offset: int) -> list[HistoryEntry]:
        query = (
            select(AnalysisRecord)
            .order_by(AnalysisRecord.created_at.desc(), AnalysisRecord.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return [
            HistoryEntry(
                id=record.id,
                created_at=record.created_at.astimezone(UTC)
                if record.created_at.tzinfo
                else record.created_at.replace(tzinfo=UTC),
                mode=record.mode,
                intensity=record.intensity,
                text=record.text,
                result=record.result,
            )
            for record in self.session.scalars(query)
        ]

    def delete(self, entry_id: UUID) -> bool:
        statement = (
            delete(AnalysisRecord)
            .where(AnalysisRecord.id == entry_id)
            .returning(AnalysisRecord.id)
        )
        deleted_id = self.session.execute(statement).scalar_one_or_none()
        self.session.commit()
        return deleted_id is not None
