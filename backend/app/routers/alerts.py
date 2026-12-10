import os
import smtplib
from email.message import EmailMessage
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.task import Task
from app.models.user import User
from app.models.alert import DeadlineAlertLog
from app.auth.security import RoleChecker
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/alerts", tags=["Deadline Alert Emails"])


class SendAlertRequest(BaseModel):
    custom_message: Optional[str] = None


def dispatch_email(to_email: str, subject: str, body: str) -> str:
    """Send email via SMTP if configured; otherwise log cleanly in demo mode."""
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_from = os.getenv("SMTP_FROM", smtp_user or "noreply@minijira.local")

    if not smtp_host or not smtp_user or not smtp_password:
        return "logged_demo"

    msg = EmailMessage()
    msg["From"] = smtp_from
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.send_message(msg)
        return "sent_smtp"
    except Exception:
        return "failed"


def _send_and_log_alert(db: Session, task: Task, sender: User, custom_message: Optional[str] = None) -> DeadlineAlertLog:
    if not task.assignee_id or not task.assignee:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task has no assigned developer to notify."
        )
    if not task.deadline:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task does not have a deadline set."
        )

    dev = task.assignee
    deadline_str = task.deadline.strftime("%b %d, %Y at %H:%M UTC")
    project_key = task.project.key if task.project else "PRJ"
    subject = f"[Deadline Reminder - 24h] {project_key}-{task.id}: {task.title}"

    body = (
        f"Hello {dev.full_name},\n\n"
        f"This is a deadline reminder from {sender.full_name}.\n\n"
        f"Task: [{project_key}-{task.id}] {task.title}\n"
        f"Priority: {task.priority.upper()}\n"
        f"Current Status: {task.status.replace('_', ' ').title()}\n"
        f"Submission Deadline: {deadline_str}\n"
    )
    if custom_message:
        body += f"\nManager Note:\n{custom_message}\n"
    body += "\nPlease complete and submit your task before the deadline.\n\n— Mini Jira"

    delivery_status = dispatch_email(dev.email, subject, body)

    log = DeadlineAlertLog(
        task_id=task.id,
        recipient_user_id=dev.id,
        recipient_email=dev.email,
        sent_by_user_id=sender.id,
        subject=subject,
        message=body,
        delivery_status=delivery_status,
    )
    db.add(log)
    create_notification(
        db=db,
        user_id=dev.id,
        notif_type="deadline_approaching",
        title=f"24h Deadline Alert: {project_key}-{task.id}",
        message=f'{sender.full_name} sent a deadline reminder for "{task.title}" (due {deadline_str}).',
        link=f"/tasks?project={task.project_id}&highlight={task.id}",
        actor_id=sender.id,
    )
    db.commit()
    db.refresh(log)
    return log


@router.get("/due-soon")
def get_due_soon_tasks(
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    """Return incomplete assigned tasks due within 24 hours (or already overdue)."""
    now = datetime.utcnow()
    cutoff = now + timedelta(hours=24)

    tasks = (
        db.query(Task)
        .filter(
            Task.status != "done",
            Task.assignee_id.isnot(None),
            Task.deadline.isnot(None),
            Task.deadline <= cutoff,
        )
        .order_by(Task.deadline.asc())
        .all()
    )

    recent_cutoff = now - timedelta(hours=24)
    recent_alerted_task_ids = {
        row[0]
        for row in db.query(DeadlineAlertLog.task_id)
        .filter(DeadlineAlertLog.created_at >= recent_cutoff)
        .all()
    }

    result = []
    for t in tasks:
        diff_hours = round((t.deadline - now).total_seconds() / 3600, 1)
        result.append({
            "task_id": t.id,
            "issue_key": f"{t.project.key}-{t.id}" if t.project else f"PRJ-{t.id}",
            "title": t.title,
            "priority": t.priority,
            "status": t.status,
            "deadline": t.deadline.isoformat(),
            "hours_remaining": diff_hours,
            "is_overdue": diff_hours < 0,
            "assignee_id": t.assignee_id,
            "assignee_name": t.assignee.full_name if t.assignee else "Unassigned",
            "assignee_email": t.assignee.email if t.assignee else "",
            "alert_sent_recently": t.id in recent_alerted_task_ids,
        })
    return result


@router.post("/send/{task_id}", status_code=status.HTTP_201_CREATED)
def send_deadline_alert_for_task(
    task_id: int,
    payload: SendAlertRequest = SendAlertRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    """Send a 24-hour deadline alert email to the developer assigned to a specific task."""
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    log = _send_and_log_alert(db, task, current_user, payload.custom_message)
    return {
        "id": log.id,
        "task_id": log.task_id,
        "recipient_email": log.recipient_email,
        "subject": log.subject,
        "delivery_status": log.delivery_status,
        "message": (
            f"Email sent via SMTP to {log.recipient_email}."
            if log.delivery_status == "sent_smtp"
            else f"Alert logged for {log.recipient_email} (configure SMTP_HOST/SMTP_USER/SMTP_PASSWORD in .env for live SMTP delivery)."
        ),
        "created_at": log.created_at.isoformat(),
    }


@router.post("/send-all-due-soon")
def send_all_due_soon_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    """Batch-send 24-hour deadline alerts to all developers with unalerted due-soon tasks."""
    now = datetime.utcnow()
    cutoff = now + timedelta(hours=24)
    recent_cutoff = now - timedelta(hours=24)

    recent_alerted = {
        row[0]
        for row in db.query(DeadlineAlertLog.task_id)
        .filter(DeadlineAlertLog.created_at >= recent_cutoff)
        .all()
    }

    tasks = (
        db.query(Task)
        .filter(
            Task.status != "done",
            Task.assignee_id.isnot(None),
            Task.deadline.isnot(None),
            Task.deadline <= cutoff,
        )
        .all()
    )

    sent_count = 0
    recipients = []
    for t in tasks:
        if t.id in recent_alerted:
            continue
        log = _send_and_log_alert(db, t, current_user)
        sent_count += 1
        recipients.append(log.recipient_email)

    return {
        "sent_count": sent_count,
        "recipients": recipients,
        "detail": f"Sent {sent_count} deadline alert(s)." if sent_count > 0 else "No pending 24-hour alerts to send.",
    }


@router.get("/history")
def get_alert_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    """Return recent 24-hour deadline alert logs."""
    logs = db.query(DeadlineAlertLog).order_by(DeadlineAlertLog.created_at.desc()).limit(25).all()
    return [
        {
            "id": l.id,
            "task_id": l.task_id,
            "recipient_email": l.recipient_email,
            "recipient_name": l.recipient.full_name if l.recipient else l.recipient_email,
            "sent_by_name": l.sent_by.full_name if l.sent_by else "Manager",
            "subject": l.subject,
            "delivery_status": l.delivery_status,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
