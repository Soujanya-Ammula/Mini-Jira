from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database.session import Base


class PerformanceEvent(Base):
    __tablename__ = "performance_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    activity_type = Column(String(100), nullable=False)
    activity_label = Column(String(255), nullable=False)
    points = Column(Integer, nullable=False)
    note = Column(String(500), nullable=True)
    awarded_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", foreign_keys=[user_id], backref="performance_events")
    awarded_by = relationship("User", foreign_keys=[awarded_by_id])
