"""Authentication and profile endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Skill, User, UserSkill
from ..nlp.taxonomy import ROLES
from ..schemas import (
    LoginRequest, PasswordChange, ProfileUpdate, RegisterRequest, TokenOut, UserOut, UserSkillIn, UserSkillOut,
)
from ..rate_limit import login_limiter, register_limiter
from ..security import create_access_token, hash_password, password_problems, verify_password

router = APIRouter(tags=["auth"])


@router.get("/auth/register-options")
def register_options() -> dict:
    """Public role list for the registration form (no listing data is exposed)."""
    return {"roles": list(ROLES)}


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenOut:
    register_limiter.check(request)
    problems = password_problems(payload.password)
    if problems:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=" ".join(problems))
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    user = User(
        name=payload.name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role="student",
        experience_level=payload.experience_level or "entry",
        preferred_role=payload.preferred_role,
        preferred_location=payload.preferred_location,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email, user.role, user.token_version)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenOut)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)) -> TokenOut:
    login_limiter.check(request)
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")
    token = create_access_token(user.id, user.email, user.role, user.token_version)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/auth/me", response_model=UserOut)
def update_profile(payload: ProfileUpdate, user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)) -> UserOut:
    data = payload.model_dump(exclude_unset=True)
    if "experience_level" in data and data["experience_level"] not in {"intern", "entry", "mid", "senior", "lead"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid experience level")
    for key, value in data.items():
        setattr(user, key, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/auth/password")
def change_password(payload: PasswordChange, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)) -> dict:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    problems = password_problems(payload.new_password)
    if problems:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=" ".join(problems))
    user.password_hash = hash_password(payload.new_password)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return {"status": "password updated"}


def _skill_payload(db: Session, user_id: int) -> list[UserSkillOut]:
    rows = db.execute(
        select(UserSkill, Skill).join(Skill, Skill.id == UserSkill.skill_id)
        .where(UserSkill.user_id == user_id).order_by(Skill.canonical_name)
    ).all()
    return [
        UserSkillOut(id=us.id, skill_id=skill.id, skill_name=skill.canonical_name,
                     category=skill.category, proficiency=us.proficiency)
        for us, skill in rows
    ]


@router.get("/profile/skills", response_model=list[UserSkillOut])
def list_user_skills(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _skill_payload(db, user.id)


@router.post("/profile/skills", response_model=list[UserSkillOut], status_code=status.HTTP_201_CREATED)
def add_user_skill(payload: UserSkillIn, user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    skill = db.get(Skill, payload.skill_id)
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    if payload.proficiency not in {"beginner", "intermediate", "advanced", "expert"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid proficiency level")
    existing = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill.id))
    if existing is None:
        db.add(UserSkill(user_id=user.id, skill_id=skill.id, proficiency=payload.proficiency))
    else:
        existing.proficiency = payload.proficiency
    db.commit()
    return _skill_payload(db, user.id)


@router.patch("/profile/skills/{skill_id}", response_model=list[UserSkillOut])
def update_user_skill(skill_id: int, payload: UserSkillIn, user: User = Depends(get_current_user),
                      db: Session = Depends(get_db)):
    if payload.proficiency not in {"beginner", "intermediate", "advanced", "expert"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid proficiency level")
    row = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill_id))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill is not in your profile")
    row.proficiency = payload.proficiency
    db.commit()
    return _skill_payload(db, user.id)


@router.delete("/profile/skills/{skill_id}", response_model=list[UserSkillOut])
def remove_user_skill(skill_id: int, user: User = Depends(get_current_user),
                      db: Session = Depends(get_db)):
    row = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill_id))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill is not in your profile")
    db.delete(row)
    db.commit()
    return _skill_payload(db, user.id)
