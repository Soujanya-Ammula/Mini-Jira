from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database.session import Base


class DeadlineAlertLog(Base):
    __tablename__ = "deadline_alert_logs"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    recipient_email = Column(String(255), nullable=False)
    sent_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    subject = Column(String(255), nullable=False)
    message = Column(String(2000), nullable=False)
    delivery_status = Column(String(50), default="logged_demo", nullable=False)  # sent_smtp, logged_demo, failed
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    task = relationship("Task", backref="deadline_alerts")
    recipient = relationship("User", foreign_keys=[recipient_user_id])
    sent_by = relationship("User", foreign_keys=[sent_by_user_id])
