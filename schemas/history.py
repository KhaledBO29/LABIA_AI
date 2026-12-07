from datetime import datetime
from uuid import UUID

from schemas.analysis import AnalysisRequest, AnalysisResponse


class HistoryEntry(AnalysisRequest):
    id: UUID
    created_at: datetime
    result: AnalysisResponse
