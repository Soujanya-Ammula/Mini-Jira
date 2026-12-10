from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Optional
import re

from app.database.session import get_db
from app.models.project import Project
from app.models.organization import Workspace
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectUpdate, ProjectResponse
from app.auth.security import RoleChecker, get_current_user
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/projects", tags=["Projects Management"])

def generate_sequential_project_key(db: Session) -> str:
    """Auto-assign sequential project IDs: PRJ-001, PRJ-002, PRJ-003, ..."""
    existing_keys = [row[0] for row in db.query(Project.key).all()]
    max_num = 0
    for key in existing_keys:
        match = re.match(r"^PRJ-(\d+)$", (key or "").upper())
        if match:
            max_num = max(max_num, int(match.group(1)))

    next_num = max_num + 1
    candidate = f"PRJ-{next_num:03d}"
    while db.query(Project).filter(Project.key == candidate).first():
        next_num += 1
        candidate = f"PRJ-{next_num:03d}"
    return candidate

@router.get("", response_model=List[ProjectResponse])
def get_projects(
    workspace_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Project)
    if workspace_id:
        query = query.filter((Project.workspace_id == workspace_id) | (Project.workspace_id.is_(None)))
    if status_filter:
        query = query.filter(Project.status == status_filter)
    return query.order_by(Project.created_at.desc()).all()

@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found."
        )
    return project

@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    project_in: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    owner = db.query(User).filter(User.id == project_in.owner_id).first()
    if not owner:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project owner user not found."
        )

    # Always auto-assign sequential project ID by default if not explicitly provided
    if project_in.key and project_in.key.strip():
        final_key = project_in.key.strip().upper()
        existing = db.query(Project).filter(Project.key == final_key).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"A project with ID '{final_key}' already exists."
            )
    else:
        final_key = generate_sequential_project_key(db)

    # Attach to first workspace if not provided
    ws_id = project_in.workspace_id
    if not ws_id:
        first_ws = db.query(Workspace).first()
        ws_id = first_ws.id if first_ws else None

    project = Project(
        name=project_in.name,
        key=final_key,
        description=project_in.description,
        category=project_in.category or "Software",
        status=project_in.status or "active",
        priority=project_in.priority or "medium",
        workspace_id=ws_id,
        start_date=project_in.start_date,
        end_date=project_in.end_date,
        owner_id=project_in.owner_id
    )

    db.add(project)
    db.commit()
    db.refresh(project)

    # Notify active team members about new project creation
    active_users = db.query(User).filter(User.is_active == True, User.id != current_user.id).all()
    for u in active_users:
        create_notification(
            db=db,
            user_id=u.id,
            notif_type="project_activity",
            title=f"New project created: {project.key}",
            message=f'{current_user.full_name} created project "{project.name}" ({project.category}).',
            link=f"/projects?highlight={project.id}",
            actor_id=current_user.id,
        )
    if active_users:
        db.commit()

    return project

@router.put("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    project_in: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin", "manager"]))
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found."
        )

    update_data = project_in.dict(exclude_unset=True)
    if "key" in update_data and update_data["key"]:
        new_key = update_data["key"].strip().upper()
        if new_key != project.key:
            existing = db.query(Project).filter(Project.key == new_key).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Key '{new_key}' is already in use by another project."
                )
            update_data["key"] = new_key

    for key, value in update_data.items():
        setattr(project, key, value)

    db.commit()
    db.refresh(project)
    return project

@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleChecker(["admin"]))
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found."
        )
    db.delete(project)
    db.commit()
    return None
