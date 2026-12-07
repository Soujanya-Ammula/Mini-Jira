from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime
from typing import Dict, Any, List

from app.database.session import get_db
from app.models.user import User
from app.models.task import Task
from app.models.review import ProjectReview
from app.models.performance import PerformanceEvent
from app.schemas.performance import PerformanceAwardCreate, PerformanceEventOut
from app.auth.security import get_current_user

router = APIRouter(prefix="/api/performance", tags=["Performance Rewards"])

# Step 1: Official Activity Points Matrix
ACTIVITY_RULES: List[Dict[str, Any]] = [
    {"key": "complete_task", "label": "Complete a Task", "points": 10, "category": "delivery"},
    {"key": "complete_before_deadline", "label": "Complete Before Deadline", "points": 20, "category": "delivery"},
    {"key": "fix_bug", "label": "Fix a Bug", "points": 15, "category": "quality"},
    {"key": "complete_code_review", "label": "Complete Code Review", "points": 10, "category": "collaboration"},
    {"key": "high_priority_feature", "label": "Create High Priority Feature", "points": 20, "category": "impact"},
    {"key": "sprint_completed", "label": "Sprint Completed Successfully", "points": 30, "category": "delivery"},
    {"key": "positive_manager_review", "label": "Positive Manager Review", "points": 25, "category": "recognition"},
    {"key": "helpful_documentation", "label": "Helpful Documentation", "points": 5, "category": "collaboration"},
    {"key": "miss_deadline", "label": "Miss Deadline", "points": -10, "category": "penalty"},
    {"key": "task_rejected", "label": "Task Rejected", "points": -15, "category": "penalty"},
]

ACTIVITY_MAP: Dict[str, Dict[str, Any]] = {rule["key"]: rule for rule in ACTIVITY_RULES}

# Step 2: Official Reward Levels Matrix
REWARD_LEVELS: List[Dict[str, Any]] = [
    {
        "level": "Beginner",
        "min_points": 0,
        "max_points": 49,
        "range_label": "0 – 49",
        "badge": "🟤",
        "reward": "Participation Certificate",
        "bonus": "Participation Certificate",
        "perks": ["Participation Certificate", "Beginner Badge"],
    },
    {
        "level": "Bronze",
        "min_points": 50,
        "max_points": 99,
        "range_label": "50 – 99",
        "badge": "🥉",
        "reward": "Appreciation Certificate",
        "bonus": "Appreciation Certificate",
        "perks": ["Appreciation Certificate", "Bronze Badge"],
    },
    {
        "level": "Silver",
        "min_points": 100,
        "max_points": 149,
        "range_label": "100 – 149",
        "badge": "🥈",
        "reward": "₹1,000 Performance Bonus",
        "bonus": "₹1,000 Performance Bonus",
        "perks": ["₹1,000 Performance Bonus", "Silver Badge"],
    },
    {
        "level": "Gold",
        "min_points": 150,
        "max_points": 199,
        "range_label": "150 – 199",
        "badge": "🥇",
        "reward": "₹3,000 Performance Bonus",
        "bonus": "₹3,000 Performance Bonus",
        "perks": ["₹3,000 Performance Bonus", "Gold Badge"],
    },
    {
        "level": "Platinum",
        "min_points": 200,
        "max_points": 249,
        "range_label": "200 – 249",
        "badge": "💎",
        "reward": "₹5,000 Bonus + Employee of the Month",
        "bonus": "₹5,000 Performance Bonus",
        "perks": ["₹5,000 Performance Bonus", "Employee of the Month", "Platinum Badge"],
    },
    {
        "level": "Elite",
        "min_points": 250,
        "max_points": 299,
        "range_label": "250 – 299",
        "badge": "👑",
        "reward": "₹8,000 Bonus + Extra Paid Leave",
        "bonus": "₹8,000 Performance Bonus",
        "perks": ["₹8,000 Performance Bonus", "Extra Paid Leave", "Elite Badge"],
    },
    {
        "level": "Legend",
        "min_points": 300,
        "max_points": None,
        "range_label": "300+",
        "badge": "🏆",
        "reward": "₹10,000 Bonus + Hall of Fame Recognition",
        "bonus": "₹10,000 Performance Bonus",
        "perks": ["₹10,000 Performance Bonus", "Hall of Fame Recognition", "Legend Badge"],
    },
]


def resolve_level_info(points: int) -> Dict[str, Any]:
    effective_points = max(points, 0)
    current_idx = 0
    for idx, tier in enumerate(REWARD_LEVELS):
        max_pts = tier["max_points"]
        if max_pts is None:
            if effective_points >= tier["min_points"]:
                current_idx = idx
                break
        else:
            if tier["min_points"] <= effective_points <= max_pts:
                current_idx = idx
                break

    current_tier = REWARD_LEVELS[current_idx]
    next_tier = REWARD_LEVELS[current_idx + 1] if current_idx + 1 < len(REWARD_LEVELS) else None

    if next_tier:
        next_target = next_tier["min_points"]
        remaining = max(next_target - effective_points, 0)
        progress_percent = min(round((effective_points / next_target) * 100), 100) if next_target > 0 else 100
    else:
        next_target = current_tier["min_points"]
        remaining = 0
        progress_percent = 100

    return {
        "current_level": current_tier["level"],
        "current_badge": current_tier["badge"],
        "current_reward": current_tier["reward"],
        "next_level": next_tier["level"] if next_tier else None,
        "next_badge": next_tier["badge"] if next_tier else current_tier["badge"],
        "next_reward": next_tier["reward"] if next_tier else current_tier["reward"],
        "next_perks": next_tier["perks"] if next_tier else current_tier["perks"],
        "next_target": next_target,
        "points_remaining": remaining,
        "progress_percent": progress_percent,
    }


def compute_user_performance(user: User, tasks: List[Task], reviews: List[ProjectReview], events: List[PerformanceEvent]) -> Dict[str, Any]:
    now = datetime.utcnow()

    tasks_completed = 0
    completed_before_deadline = 0
    bug_fixes = 0
    code_reviews = 0
    high_priority_features = 0
    sprints_completed = 0
    manager_reviews = 0
    documentation_count = 0
    deadlines_missed = 0
    tasks_rejected = 0

    points = 0

    # 1. Calculate points from live tasks assigned to the user
    for t in tasks:
        title_lower = (t.title or "").lower()
        desc_lower = (t.description or "").lower()
        is_bug = ("bug" in title_lower) or ("fix" in title_lower) or ("bug" in desc_lower)
        is_doc = ("doc" in title_lower) or ("readme" in title_lower) or ("guide" in title_lower)

        if t.status == "done":
            tasks_completed += 1
            points += 10  # Complete a Task (+10)

            if is_bug:
                bug_fixes += 1
                points += 15  # Fix a Bug (+15)
            elif t.priority == "high":
                high_priority_features += 1
                points += 20  # Create High Priority Feature (+20)

            if is_doc:
                documentation_count += 1
                points += 5  # Helpful Documentation (+5)

            if t.deadline and t.deadline >= t.created_at:
                # Completed task that had a deadline and isn't overdue
                if t.deadline >= now:
                    completed_before_deadline += 1
                    points += 20  # Complete Before Deadline (+20)
        else:
            if t.deadline and t.deadline < now:
                deadlines_missed += 1
                points -= 10  # Miss Deadline (-10)

    # 2. Calculate points from project reviews
    for r in reviews:
        if r.status == "approved":
            code_reviews += 1
            points += 10  # Complete Code Review (+10)
        elif r.status == "changes_requested":
            tasks_rejected += 1
            points -= 15  # Task Rejected (-15)

    # 3. Add points from explicit PerformanceEvent awards/deductions
    for ev in events:
        points += ev.points
        key = ev.activity_type
        if key == "complete_task":
            tasks_completed += 1
        elif key == "complete_before_deadline":
            completed_before_deadline += 1
        elif key == "fix_bug":
            bug_fixes += 1
        elif key == "complete_code_review":
            code_reviews += 1
        elif key == "high_priority_feature":
            high_priority_features += 1
        elif key == "sprint_completed":
            sprints_completed += 1
        elif key == "positive_manager_review":
            manager_reviews += 1
        elif key == "helpful_documentation":
            documentation_count += 1
        elif key == "miss_deadline":
            deadlines_missed += 1
        elif key == "task_rejected":
            tasks_rejected += 1

    final_score = max(points, 0)
    level_info = resolve_level_info(final_score)

    return {
        "user_id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "current_points": final_score,
        "raw_points": points,
        **level_info,
        "monthly_summary": {
            "tasks_completed": tasks_completed,
            "completed_before_deadline": completed_before_deadline,
            "bug_fixes": bug_fixes,
            "code_reviews": code_reviews,
            "high_priority_features": high_priority_features,
            "sprints_completed": sprints_completed,
            "manager_reviews": manager_reviews,
            "documentation": documentation_count,
            "deadlines_missed": deadlines_missed,
            "tasks_rejected": tasks_rejected,
        },
    }


@router.get("/summary")
def get_performance_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    users = db.query(User).filter(User.is_active == True).all()
    all_tasks = db.query(Task).all()
    all_reviews = db.query(ProjectReview).all()
    all_events = db.query(PerformanceEvent).order_by(PerformanceEvent.created_at.desc()).all()

    tasks_by_user: Dict[int, List[Task]] = {}
    for t in all_tasks:
        if t.assignee_id:
            tasks_by_user.setdefault(t.assignee_id, []).append(t)

    reviews_by_user: Dict[int, List[ProjectReview]] = {}
    for r in all_reviews:
        if r.reviewer_id:
            reviews_by_user.setdefault(r.reviewer_id, []).append(r)

    events_by_user: Dict[int, List[PerformanceEvent]] = {}
    for ev in all_events:
        events_by_user.setdefault(ev.user_id, []).append(ev)

    user_lookup = {u.id: u for u in users}

    leaderboard = []
    for u in users:
        perf = compute_user_performance(
            u,
            tasks_by_user.get(u.id, []),
            reviews_by_user.get(u.id, []),
            events_by_user.get(u.id, []),
        )
        leaderboard.append(perf)

    # Sort descending by points, then by tasks completed, then alphabetically
    leaderboard.sort(
        key=lambda x: (-x["current_points"], -x["monthly_summary"]["tasks_completed"], x["full_name"].lower())
    )

    for idx, entry in enumerate(leaderboard, start=1):
        entry["rank"] = idx

    current_user_perf = next((e for e in leaderboard if e["user_id"] == current_user.id), None)
    if not current_user_perf:
        current_user_perf = compute_user_performance(
            current_user,
            tasks_by_user.get(current_user.id, []),
            reviews_by_user.get(current_user.id, []),
            events_by_user.get(current_user.id, []),
        )
        current_user_perf["rank"] = len(leaderboard) + 1

    recent_events = []
    for ev in all_events[:15]:
        target_u = user_lookup.get(ev.user_id)
        awarded_u = user_lookup.get(ev.awarded_by_id) if ev.awarded_by_id else None
        recent_events.append({
            "id": ev.id,
            "user_id": ev.user_id,
            "user_name": target_u.full_name if target_u else f"User #{ev.user_id}",
            "activity_type": ev.activity_type,
            "activity_label": ev.activity_label,
            "points": ev.points,
            "note": ev.note,
            "awarded_by_name": awarded_u.full_name if awarded_u else "System",
            "created_at": ev.created_at.isoformat(),
        })

    return {
        "activity_rules": ACTIVITY_RULES,
        "reward_levels": REWARD_LEVELS,
        "leaderboard": leaderboard,
        "current_user": current_user_perf,
        "recent_events": recent_events,
    }


@router.post("/award", response_model=PerformanceEventOut, status_code=status.HTTP_201_CREATED)
def award_performance_points(
    payload: PerformanceAwardCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in ["admin", "manager"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only managers and administrators can award or deduct performance points.",
        )

    rule = ACTIVITY_MAP.get(payload.activity_type)
    if not rule:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid activity type.",
        )

    target_user = db.query(User).filter(User.id == payload.user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target employee not found.",
        )

    event = PerformanceEvent(
        user_id=target_user.id,
        activity_type=rule["key"],
        activity_label=rule["label"],
        points=rule["points"],
        note=payload.note,
        awarded_by_id=current_user.id,
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    return PerformanceEventOut(
        id=event.id,
        user_id=event.user_id,
        user_name=target_user.full_name,
        activity_type=event.activity_type,
        activity_label=event.activity_label,
        points=event.points,
        note=event.note,
        awarded_by_name=current_user.full_name,
        created_at=event.created_at,
    )
