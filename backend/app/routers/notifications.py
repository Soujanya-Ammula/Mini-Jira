from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.notification import Notification
from app.models.task import Task
from app.models.user import User
from app.auth.security import get_current_user

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


class NotificationReadUpdate(BaseModel):
    is_read: bool


def create_notification(
    db: Session,
    user_id: int,
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    actor_id: Optional[int] = None,
    commit: bool = False,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        is_read=False,
        link=link,
        actor_id=actor_id,
    )
    db.add(notif)
    if commit:
        db.commit()
        db.refresh(notif)
    return notif


def _sync_approaching_deadlines(db: Session, user: User) -> None:
    """Create approaching-deadline notifications for tasks due within 48h (deduplicated per day)."""
    now = datetime.utcnow()
    cutoff = now + timedelta(hours=48)
    recent_window = now - timedelta(hours=24)

    due_tasks = (
        db.query(Task)
        .filter(
            Task.assignee_id == user.id,
            Task.status != "done",
            Task.deadline.isnot(None),
            Task.deadline <= cutoff,
        )
        .all()
    )

    if not due_tasks:
        return

    existing_recent = (
        db.query(Notification.link)
        .filter(
            Notification.user_id == user.id,
            Notification.type == "deadline_approaching",
            Notification.created_at >= recent_window,
        )
        .all()
    )
    existing_links = {row[0] for row in existing_recent if row[0]}

    added = False
    for t in due_tasks:
        link = f"/tasks?project={t.project_id}&highlight={t.id}"
        if link in existing_links:
            continue
        is_overdue = t.deadline < now
        date_str = t.deadline.strftime("%b %d, %Y")
        proj_key = t.project.key if t.project else "PRJ"
        title = (
            f"Overdue task: {proj_key}-{t.id}"
            if is_overdue
            else f"Approaching deadline: {proj_key}-{t.id}"
        )
        msg = (
            f'"{t.title}" was due on {date_str}. Please update or submit it.'
            if is_overdue
            else f'"{t.title}" is due on {date_str}.'
        )
        create_notification(
            db=db,
            user_id=user.id,
            notif_type="deadline_approaching",
            title=title,
            message=msg,
            link=link,
        )
        existing_links.add(link)
        added = True

    if added:
        db.commit()


def _serialize_notification(n: Notification) -> dict:
    return {
        "id": n.id,
        "user_id": n.user_id,
        "type": n.type,
        "title": n.title,
        "message": n.message,
        "is_read": n.is_read,
        "link": n.link,
        "actor_name": n.actor.full_name if n.actor else None,
        "created_at": n.created_at.isoformat(),
    }


@router.get("")
def list_notifications(
    status_filter: str = Query("all", alias="status"),  # all, unread, read
    type_filter: Optional[str] = Query(None, alias="type"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _sync_approaching_deadlines(db, current_user)

    base_q = db.query(Notification).filter(Notification.user_id == current_user.id)
    total_count = base_q.count()
    unread_count = base_q.filter(Notification.is_read == False).count()

    q = base_q
    if status_filter == "unread":
        q = q.filter(Notification.is_read == False)
    elif status_filter == "read":
        q = q.filter(Notification.is_read == True)

    if type_filter and type_filter != "all":
        q = q.filter(Notification.type == type_filter)

    items = q.order_by(Notification.created_at.desc()).limit(100).all()

    return {
        "items": [_serialize_notification(n) for n in items],
        "unread_count": unread_count,
        "total_count": total_count,
    }


@router.patch("/{notif_id}/read")
def update_notification_read_status(
    notif_id: int,
    payload: NotificationReadUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    notif.is_read = payload.is_read
    db.commit()
    db.refresh(notif)
    return _serialize_notification(notif)


@router.post("/mark-all-read")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)
        .update({"is_read": True})
    )
    db.commit()
    return {"updated": updated}


@router.delete("/{notif_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notification(
    notif_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    db.delete(notif)
    db.commit()
    return None
