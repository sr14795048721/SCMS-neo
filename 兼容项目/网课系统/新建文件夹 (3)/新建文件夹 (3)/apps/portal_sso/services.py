"""SCMS 门户票据验签与账号解析。

票据由 SCMS 后端签发，格式为 ``base64url(payload).base64url(HMAC-SHA256)``；
载荷字段：``uid``（SCMS 用户 ID）、``username``、``role``、``exp``、``nonce``，
可选 ``club_role``（用户在社团中的最高干部职位，普通社员不携带）。
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

from django.conf import settings

from apps.accounts.models import User, UserRole

# SCMS 全局角色 -> 云课角色
ROLE_MAP = {
    "SUPER_ADMIN": UserRole.SUPER_ADMIN,
    "ADMIN": UserRole.ORG_ADMIN,
    "CLUB_MANAGER": UserRole.TEACHER,
    "STUDENT": UserRole.STUDENT,
}

# SCMS 社团干部角色 -> 云课角色：
# 社长/副社长按社团管理员对待，部长/秘书/财务按指导老师对待，普通社员按学生。
CLUB_ROLE_MAP = {
    "PRESIDENT": UserRole.ORG_ADMIN,
    "VICE_PRESIDENT": UserRole.ORG_ADMIN,
    "MINISTER": UserRole.TEACHER,
    "SECRETARY": UserRole.TEACHER,
    "TREASURER": UserRole.TEACHER,
    "MEMBER": UserRole.STUDENT,
}

# 云课角色等级，用于「只升不降」比较与同名账号绑定判断。
ROLE_RANK = {
    UserRole.GUEST: 0,
    UserRole.STUDENT: 1,
    UserRole.TEACHER: 2,
    UserRole.ORG_ADMIN: 3,
    UserRole.SUPER_ADMIN: 4,
}


def _target_role(payload: dict) -> UserRole:
    """票据目标角色 = max(全局角色映射, 社团干部角色映射)。"""
    role = ROLE_MAP.get(str(payload.get("role") or ""), UserRole.STUDENT)
    club_role = CLUB_ROLE_MAP.get(str(payload.get("club_role") or ""))
    if club_role is not None and ROLE_RANK[club_role] > ROLE_RANK[role]:
        role = club_role
    return role


def _base64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def verify_ticket(ticket: str) -> dict | None:
    """验签并校验有效期；失败返回 None。"""
    if not ticket or "." not in ticket:
        return None

    body, signature = ticket.rsplit(".", 1)
    secret = str(getattr(settings, "PORTAL_SSO_SECRET", "")).encode("utf-8")
    if not secret:
        return None

    expected = hmac.new(secret, body.encode("utf-8"), hashlib.sha256).digest()
    try:
        provided = _base64url_decode(signature)
    except (ValueError, base64.binascii.Error):
        return None
    if not hmac.compare_digest(expected, provided):
        return None

    try:
        payload = json.loads(_base64url_decode(body))
    except (ValueError, json.JSONDecodeError):
        return None
    if not isinstance(payload, dict):
        return None

    expires_at = payload.get("exp")
    if not isinstance(expires_at, (int, float)) or expires_at < time.time():
        return None
    if not isinstance(payload.get("uid"), int):
        return None
    return payload


def resolve_user(payload: dict) -> User:
    """按 SCMS 用户 ID 查找或创建云课账号，并按「只升不降」同步角色。"""
    scms_user_id = int(payload["uid"])
    role = _target_role(payload)

    user = User.objects.filter(scms_user_id=scms_user_id).first()
    if user is not None:
        # 只升不降：票据目标角色不高于本地角色时保持不变（如本地手工调高的角色）。
        if user.role != role and ROLE_RANK.get(role, 0) >= ROLE_RANK.get(user.role, 0):
            user.role = role
            user.save(update_fields=["role", "is_staff", "updated_at"])
        return user

    username = str(payload.get("username") or "").strip()[:150] or f"scms_{scms_user_id}"
    existing = User.objects.filter(username=username).first()
    # 只有「未被接管且本地角色不高于票据目标角色」的同名账号才允许绑定：
    # 目标角色更高（干部登录）可升级接管，本地更高（如手工建的管理员）则不抢占，
    # 改为新建独立账号，避免低权限票据覆盖本地高权限账号。
    if existing is not None and existing.scms_user_id is None \
            and ROLE_RANK.get(role, 0) >= ROLE_RANK.get(existing.role, 0):
        existing.scms_user_id = scms_user_id
        existing.role = role
        # 账号由 SCMS 接管后必须废弃原本地密码，否则仍能绕过统一授权登录
        existing.set_unusable_password()
        existing.save(update_fields=["scms_user_id", "role", "is_staff", "password", "updated_at"])
        return existing

    if existing is not None:
        # 用户名已被其他账号占用，退回带 SCMS ID 的用户名
        username = f"{username}_{scms_user_id}"[:150]
        if User.objects.filter(username=username).exists():
            username = f"scms_{scms_user_id}"

    user = User(
        username=username,
        scms_user_id=scms_user_id,
        display_name=str(payload.get("name") or "")[:50],
        role=role,
        is_active=True,
    )
    user.set_unusable_password()
    user.save()
    return user
