from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database.session import get_db
from app.models.task import Task
from app.models.project import Project
from app.models.user import User
from app.schemas.task import TaskCreate, TaskUpdate, TaskResponse
from app.auth.security import RoleChecker, get_current_user
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/tasks", tags=["Tasks Management"])

@router.get("", response_model=List[TaskResponse])
def get_tasks(
    project_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Task)
    if project_id is not None:
        query = query.filter(Task.project_id == project_id)
    return query.all()

@router.get("/my", response_model=List[TaskResponse])
def get_my_tasks(
    status_filter: Optional[str] = None,
    project_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Task).filter(Task.assignee_id == current_user.id)
    if status_filter and status_filter != "all":
        query = query.filter(Task.status == status_filter.lower())
    if project_id is not None:
        query = query.filter(Task.project_id == project_id)
    return query.order_by(Task.created_at.desc()).all()

@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found."
        )
    return task

@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    task_in: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify project exists
    project = db.query(Project).filter(Project.id == task_in.project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Linked project not found."
        )
    
    # Only managers and admins are authorized to assign tasks to developers
    if task_in.assignee_id is not None:
        if current_user.role not in ["admin", "manager"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only managers and administrators are authorized to assign tasks to developers."
            )
        assignee = db.query(User).filter(User.id == task_in.assignee_id).first()
        if not assignee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assignee developer not found."
            )

    # Only managers and admins are authorized to set deadlines
    if task_in.deadline is not None and current_user.role not in ["admin", "manager"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only managers and administrators are authorized to set task deadlines."
        )

    # Managers always create tasks in 'todo' status; developers update progress
    initial_status = "todo" if current_user.role == "manager" else task_in.status.lower()

    task = Task(
        title=task_in.title,
        description=task_in.description,
        status=initial_status,
        priority=task_in.priority.lower(),
        project_id=task_in.project_id,
        assignee_id=task_in.assignee_id,
        deadline=task_in.deadline
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    # Notify assigned developer of new task assignment
    if task.assignee_id:
        create_notification(
            db=db,
            user_id=task.assignee_id,
            notif_type="task_assigned",
            title=f"New task assigned: {project.key}-{task.id}",
            message=f'{current_user.full_name} assigned "{task.title}" ({task.priority} priority) to you.',
            link=f"/tasks?project={task.project_id}&highlight={task.id}",
            actor_id=current_user.id,
            commit=True,
        )

    return task

@router.put("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    task_in: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found."
        )

    old_status = task.status
    old_assignee_id = task.assignee_id

    # Only managers and admins can set or update deadlines
    if "deadline" in task_in.model_fields_set:
        if current_user.role not in ["admin", "manager"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only managers and administrators are authorized to set or modify task deadlines."
            )
        task.deadline = task_in.deadline

    if task_in.title is not None:
        task.title = task_in.title
    if task_in.description is not None:
        task.description = task_in.description
    if task_in.status is not None:
        new_status = task_in.status.lower()
        if new_status != task.status and current_user.role == "manager":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Managers cannot change task status. Only developers can move tasks to On Progress or Completed."
            )
        task.status = new_status
    if task_in.priority is not None:
        task.priority = task_in.priority.lower()
    if "assignee_id" in task_in.model_fields_set and task_in.assignee_id is not None:
        if current_user.role not in ["admin", "manager"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only managers and administrators are authorized to assign or reassign tasks."
            )
        # 0 or negative assignee_id means unassigning task
        if task_in.assignee_id <= 0:
            task.assignee_id = None
        else:
            assignee = db.query(User).filter(User.id == task_in.assignee_id).first()
            if not assignee:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Assignee developer not found."
                )
            task.assignee_id = task_in.assignee_id

    db.commit()
    db.refresh(task)

    proj_key = task.project.key if task.project else "PRJ"
    task_link = f"/tasks?project={task.project_id}&highlight={task.id}"

    # Notify newly assigned developer
    if task.assignee_id and task.assignee_id != old_assignee_id:
        create_notification(
            db=db,
            user_id=task.assignee_id,
            notif_type="task_assigned",
            title=f"Task assigned to you: {proj_key}-{task.id}",
            message=f'{current_user.full_name} assigned "{task.title}" to you.',
            link=task_link,
            actor_id=current_user.id,
        )

    # Notify project owner & assignee on status update
    if task.status != old_status:
        notified_ids = set()
        if task.project and task.project.owner_id and task.project.owner_id != current_user.id:
            create_notification(
                db=db,
                user_id=task.project.owner_id,
                notif_type="status_update",
                title=f"Status updated: {proj_key}-{task.id}",
                message=f'{current_user.full_name} moved "{task.title}" to {task.status.replace("_", " ").title()}.',
                link=task_link,
                actor_id=current_user.id,
            )
            notified_ids.add(task.project.owner_id)
        if task.assignee_id and task.assignee_id != current_user.id and task.assignee_id not in notified_ids:
            create_notification(
                db=db,
                user_id=task.assignee_id,
                notif_type="status_update",
                title=f"Status updated: {proj_key}-{task.id}",
                message=f'{current_user.full_name} moved "{task.title}" to {task.status.replace("_", " ").title()}.',
                link=task_link,
                actor_id=current_user.id,
            )

    db.commit()
    return task

@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found."
        )
    db.delete(task)
    db.commit()
    return None
