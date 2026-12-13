"""Role explorer and role comparison endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..analytics import engine
from ..analytics.career import role_requirements
from ..database import get_db
from ..deps import get_current_user
from ..models import User

router = APIRouter(tags=["roles"])


@router.get("/roles")
def list_roles(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return {"roles": engine.role_overview(db), "limitations": engine.LIMITATIONS}


@router.get("/roles/compare")
def compare_roles(roles: str = Query(..., description="Comma-separated role names"),
                  db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    names = [r.strip() for r in roles.split(",") if r.strip()]
    if len(names) < 2:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail="Select at least two roles to compare")
    result = engine.compare_roles(db, names[:4])
    if not result["roles"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No listings found for those roles")
    return result


@router.get("/roles/{role_name}")
def role_detail(role_name: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    overview = {r["role_name"]: r for r in engine.role_overview(db, limit=100)}
    if role_name not in overview:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found in the dataset")
    requirements, sample = role_requirements(db, role_name)
    return {**overview[role_name], "requirements": requirements, "role_sample_size": sample,
            "limitations": engine.LIMITATIONS}
