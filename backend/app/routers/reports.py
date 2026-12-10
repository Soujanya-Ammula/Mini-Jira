from datetime import datetime
from typing import Optional, Dict, List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.models.review import ProjectReview
from app.models.performance import PerformanceEvent
from app.routers.performance import compute_user_performance
from app.auth.security import get_current_user

router = APIRouter(prefix="/api/reports", tags=["Reports & Analytics"])


@router.get("/analytics")
def get_reports_analytics(
    project_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.utcnow()

    projects_q = db.query(Project)
    if project_id is not None:
        projects_q = projects_q.filter(Project.id == project_id)
    projects = projects_q.order_by(Project.created_at.desc()).all()

    tasks_q = db.query(Task)
    if project_id is not None:
        tasks_q = tasks_q.filter(Task.project_id == project_id)
    tasks = tasks_q.all()

    users = db.query(User).filter(User.is_active == True).all()
    all_reviews = db.query(ProjectReview).all()
    all_events = db.query(PerformanceEvent).all()

    project_map = {p.id: p for p in projects}
    user_map = {u.id: u for u in users}

    total_tasks = len(tasks)
    todo_tasks = sum(1 for t in tasks if t.status == "todo")
    in_progress_tasks = sum(1 for t in tasks if t.status == "in_progress")
    completed_tasks = sum(1 for t in tasks if t.status == "done")
    pending_tasks = todo_tasks + in_progress_tasks

    overdue_tasks_list = []
    pending_tasks_list = []

    for t in tasks:
        proj = project_map.get(t.project_id)
        proj_key = proj.key if proj else "PRJ"
        proj_name = proj.name if proj else f"Project #{t.project_id}"
        assignee = user_map.get(t.assignee_id) if t.assignee_id else None

        is_overdue = bool(t.status != "done" and t.deadline and t.deadline < now)
        days_overdue = max((now - t.deadline).days, 1) if is_overdue else 0

        item = {
            "id": t.id,
            "issue_key": f"{proj_key}-{t.id}",
            "title": t.title,
            "project_id": t.project_id,
            "project_name": proj_name,
            "project_key": proj_key,
            "status": t.status,
            "priority": t.priority,
            "assignee_name": assignee.full_name if assignee else "Unassigned",
            "deadline": t.deadline.isoformat() if t.deadline else None,
            "is_overdue": is_overdue,
            "days_overdue": days_overdue,
        }

        if t.status != "done":
            pending_tasks_list.append(item)
        if is_overdue:
            overdue_tasks_list.append(item)

    overdue_tasks_list.sort(key=lambda x: -x["days_overdue"])
    pending_tasks_list.sort(key=lambda x: (x["deadline"] is None, x["deadline"] or ""))

    completion_rate = round((completed_tasks / total_tasks) * 100) if total_tasks > 0 else 0

    # Project progress breakdown
    tasks_by_project: Dict[int, List[Task]] = {}
    for t in tasks:
        tasks_by_project.setdefault(t.project_id, []).append(t)

    project_progress = []
    for p in projects:
        p_tasks = tasks_by_project.get(p.id, [])
        p_total = len(p_tasks)
        p_done = sum(1 for t in p_tasks if t.status == "done")
        p_pending = p_total - p_done
        p_overdue = sum(1 for t in p_tasks if t.status != "done" and t.deadline and t.deadline < now)
        p_rate = round((p_done / p_total) * 100) if p_total > 0 else 0
        project_progress.append({
            "project_id": p.id,
            "key": p.key,
            "name": p.name,
            "category": p.category or "Software",
            "status": p.status or "active",
            "total_tasks": p_total,
            "completed_tasks": p_done,
            "pending_tasks": p_pending,
            "overdue_tasks": p_overdue,
            "completion_rate": p_rate,
        })

    # Developer performance breakdown
    tasks_by_user: Dict[int, List[Task]] = {}
    for t in tasks:
        if t.assignee_id:
            tasks_by_user.setdefault(t.assignee_id, []).append(t)

    reviews_by_user: Dict[int, List[ProjectReview]] = {}
    for r in all_reviews:
        if r.reviewer_id:
            reviews_by_user.setdefault(r.reviewer_id, []).append(r)

    events_by_user: Dict[int, List[PerformanceEvent]] = {}
    for ev in all_events:
        events_by_user.setdefault(ev.user_id, []).append(ev)

    developer_performance = []
    for u in users:
        u_tasks = tasks_by_user.get(u.id, [])
        u_total = len(u_tasks)
        u_done = sum(1 for t in u_tasks if t.status == "done")
        u_pending = u_total - u_done
        u_overdue = sum(1 for t in u_tasks if t.status != "done" and t.deadline and t.deadline < now)
        u_rate = round((u_done / u_total) * 100) if u_total > 0 else 0

        perf = compute_user_performance(
            u,
            u_tasks,
            reviews_by_user.get(u.id, []),
            events_by_user.get(u.id, []),
        )

        developer_performance.append({
            "user_id": u.id,
            "full_name": u.full_name,
            "role": u.role,
            "assigned_tasks": u_total,
            "completed_tasks": u_done,
            "pending_tasks": u_pending,
            "overdue_tasks": u_overdue,
            "completion_rate": u_rate,
            "points": perf["current_points"],
            "level": perf["current_level"],
        })

    developer_performance.sort(key=lambda x: (-x["completed_tasks"], -x["points"], x["full_name"].lower()))

    high_pri = sum(1 for t in tasks if t.priority == "high")
    med_pri = sum(1 for t in tasks if t.priority == "medium")
    low_pri = sum(1 for t in tasks if t.priority == "low")

    return {
        "summary": {
            "total_projects": len(projects),
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks,
            "todo_tasks": todo_tasks,
            "in_progress_tasks": in_progress_tasks,
            "overdue_tasks": len(overdue_tasks_list),
            "completion_rate": completion_rate,
        },
        "status_distribution": [
            {"name": "To Do", "count": todo_tasks, "color": "#94a3b8"},
            {"name": "In Progress", "count": in_progress_tasks, "color": "#2563eb"},
            {"name": "Completed", "count": completed_tasks, "color": "#10b981"},
        ],
        "priority_distribution": [
            {"name": "High", "count": high_pri, "color": "#ef4444"},
            {"name": "Medium", "count": med_pri, "color": "#f59e0b"},
            {"name": "Low", "count": low_pri, "color": "#10b981"},
        ],
        "project_progress": project_progress,
        "developer_performance": developer_performance,
        "overdue_tasks_list": overdue_tasks_list,
        "pending_tasks_list": pending_tasks_list,
    }
