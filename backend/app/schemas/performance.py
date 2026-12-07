from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class PerformanceAwardCreate(BaseModel):
    user_id: int
    activity_type: str = Field(..., min_length=2, max_length=100)
    note: Optional[str] = Field(None, max_length=500)


class PerformanceEventOut(BaseModel):
    id: int
    user_id: int
    user_name: str
    activity_type: str
    activity_label: str
    points: int
    note: Optional[str] = None
    awarded_by_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
