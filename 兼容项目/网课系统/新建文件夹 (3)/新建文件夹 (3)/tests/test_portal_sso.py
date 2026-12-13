"""门户单点登录测试：票据验签、club_role 干部映射、只升不降与同名绑定。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

from django.test import TestCase, override_settings

from apps.accounts.models import User, UserRole
from apps.portal_sso.services import resolve_user, verify_ticket
from tests.factories import make_user

SECRET = "unit-test-portal-sso-secret"


def sign_ticket(payload: dict) -> str:
    body = base64.urlsafe_b64encode(
        json.dumps(payload).encode("utf-8")
    ).rstrip(b"=").decode("ascii")
    signature = base64.urlsafe_b64encode(
        hmac.new(SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    ).rstrip(b"=").decode("ascii")
    return f"{body}.{signature}"


def make_payload(uid: int, username: str, role: str = "STUDENT", club_role: str | None = None) -> dict:
    payload = {
        "uid": uid,
        "username": username,
        "role": role,
        "exp": int(time.time()) + 60,
        "nonce": "nonce-1",
    }
    if club_role:
        payload["club_role"] = club_role
    return payload


@override_settings(PORTAL_SSO_SECRET=SECRET)
class PortalSsoTests(TestCase):
    # ------------------------------------------------------------------
    def test_verify_ticket_ok_and_expired(self):
        ticket = sign_ticket(make_payload(uid=11, username="alice"))
        payload = verify_ticket(ticket)
        self.assertIsNotNone(payload)
        self.assertEqual(payload["uid"], 11)

        expired = make_payload(uid=11, username="alice")
        expired["exp"] = int(time.time()) - 1
        self.assertIsNone(verify_ticket(sign_ticket(expired)))
        self.assertIsNone(verify_ticket("broken-ticket"))

    # ------------------------------------------------------------------
    def test_president_maps_to_org_admin(self):
        user = resolve_user(make_payload(uid=101, username="alice", club_role="PRESIDENT"))
        self.assertEqual(user.role, UserRole.ORG_ADMIN)

    def test_vice_president_maps_to_org_admin(self):
        user = resolve_user(make_payload(uid=102, username="bob", club_role="VICE_PRESIDENT"))
        self.assertEqual(user.role, UserRole.ORG_ADMIN)

    def test_minister_maps_to_teacher(self):
        user = resolve_user(make_payload(uid=103, username="carol", club_role="MINISTER"))
        self.assertEqual(user.role, UserRole.TEACHER)

    def test_treasurer_and_secretary_map_to_teacher(self):
        user = resolve_user(make_payload(uid=104, username="dave", club_role="TREASURER"))
        self.assertEqual(user.role, UserRole.TEACHER)
        user = resolve_user(make_payload(uid=105, username="erin", club_role="SECRETARY"))
        self.assertEqual(user.role, UserRole.TEACHER)

    def test_plain_member_without_club_role_stays_student(self):
        user = resolve_user(make_payload(uid=106, username="frank"))
        self.assertEqual(user.role, UserRole.STUDENT)

    def test_club_role_lower_than_global_role_is_ignored(self):
        # 全局 CLUB_MANAGER 映射为 teacher，club_role=MEMBER 不应拉低
        user = resolve_user(make_payload(uid=107, username="grace", role="CLUB_MANAGER", club_role="MEMBER"))
        self.assertEqual(user.role, UserRole.TEACHER)

    # ------------------------------------------------------------------
    def test_existing_account_upgraded_by_club_role(self):
        user = make_user("helen", role="student")
        user.scms_user_id = 201
        user.save()
        user = resolve_user(make_payload(uid=201, username="helen", club_role="PRESIDENT"))
        self.assertEqual(user.role, UserRole.ORG_ADMIN)

    def test_existing_account_never_downgraded(self):
        user = make_user("iris", role="org_admin")
        user.scms_user_id = 202
        user.save()
        user = resolve_user(make_payload(uid=202, username="iris"))
        self.assertEqual(user.role, UserRole.ORG_ADMIN)

    def test_existing_teacher_not_pulled_down_by_member_ticket(self):
        user = make_user("jack", role="teacher")
        user.scms_user_id = 203
        user.save()
        user = resolve_user(make_payload(uid=203, username="jack", club_role="MEMBER"))
        self.assertEqual(user.role, UserRole.TEACHER)

    # ------------------------------------------------------------------
    def test_same_name_local_teacher_bound_and_upgraded_by_officer(self):
        make_user("kate", role="teacher", password="Local#2026")
        user = resolve_user(make_payload(uid=301, username="kate", club_role="VICE_PRESIDENT"))
        self.assertEqual(user.id, User.objects.get(username="kate").id)
        self.assertEqual(user.scms_user_id, 301)
        self.assertEqual(user.role, UserRole.ORG_ADMIN)
        self.assertFalse(user.has_usable_password())

    def test_same_name_local_student_bound_by_teacher_ticket(self):
        make_user("liam", role="student", password="Local#2026")
        user = resolve_user(make_payload(uid=302, username="liam", role="CLUB_MANAGER"))
        self.assertEqual(user.scms_user_id, 302)
        self.assertEqual(user.role, UserRole.TEACHER)

    def test_same_name_higher_local_account_not_seized(self):
        make_user("mia", role="org_admin", password="Local#2026")
        user = resolve_user(make_payload(uid=303, username="mia"))
        self.assertNotEqual(user.username, "mia")
        self.assertEqual(user.scms_user_id, 303)
        untouched = User.objects.get(username="mia")
        self.assertIsNone(untouched.scms_user_id)
        self.assertTrue(untouched.has_usable_password())
