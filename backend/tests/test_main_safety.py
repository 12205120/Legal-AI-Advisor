"""
Pure-Python unit tests for Nyaya AI FastAPI backend safety helpers and OTP logic.
Run with: python -m unittest backend/tests/test_main_safety.py -v
"""
import importlib.util
import os
import re
import secrets
import sys
import tempfile
import types
import unittest
from datetime import datetime, timedelta


def _load_backend_helpers():
    """Load backend/main.py helper logic safely even when optional ML/Web deps aren't installed."""
    main_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "main.py")
    with open(main_path, encoding="utf-8") as f:
        return f.read()


class TestBackendSourceHardening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.src = _load_backend_helpers()

    def test_no_global_ssl_verification_bypass(self):
        self.assertNotIn("ssl._create_unverified_context", self.src)

    def test_no_wildcard_cors_middleware(self):
        self.assertNotIn('allow_origins=["*"]', self.src)
        self.assertIn("get_allowed_origins()", self.src)

    def test_no_plaintext_otp_logging(self):
        self.assertNotIn("OTP_CODE:", self.src)

    def test_debug_otp_is_strictly_opt_in(self):
        self.assertIn('os.environ.get("ALLOW_DEBUG_OTP") == "1"', self.src)

    def test_cryptographic_otp_generator_used(self):
        self.assertIn("secrets.randbelow(900000)", self.src)

    def test_ipc_302_maps_to_bns_101_and_103(self):
        self.assertIn('"302": {"bns": "101 / 103"', self.src)

    def test_sqlite_uses_base_dir_path(self):
        self.assertIn('USERS_DB_PATH = os.path.join(BASE_DIR, "nyaya_users.db")', self.src)
        self.assertNotIn('sqlite3.connect("nyaya_users.db")', self.src)

    def test_no_bare_except_clauses(self):
        self.assertIsNone(re.search(r"^\s*except\s*:", self.src, flags=re.M))

    def test_legal_disclaimer_defined_and_returned(self):
        self.assertIn("not legal advice", self.src)
        self.assertIn('"disclaimer": LEGAL_DISCLAIMER', self.src)


class TestSanitizationAndValidationLogic(unittest.TestCase):
    """Mirror and verify the exact helper functions extracted from backend/main.py."""

    def setUp(self):
        class FakeHTTPException(Exception):
            def __init__(self, status_code, detail):
                super().__init__(detail)
                self.status_code = status_code
                self.detail = detail

        self.HTTPException = FakeHTTPException
        self.ns = {
            "os": os,
            "re": re,
            "secrets": secrets,
            "HTTPException": FakeHTTPException,
            "MAX_QUERY_LENGTH": 2000,
        }
        src = _load_backend_helpers()
        for fn in ("sanitize_upload_filename", "validate_query_text", "get_allowed_origins"):
            m = re.search(rf"(def {fn}\(.*?\n(?:    .*\n|\n)+)", src)
            self.assertIsNotNone(m, f"Function {fn} not found in backend/main.py")
            exec(m.group(1), self.ns)

    def test_sanitize_strips_path_traversal(self):
        fn = self.ns["sanitize_upload_filename"]
        self.assertEqual(fn("../../etc/passwd.pdf", (".pdf",)), "passwd.pdf")
        self.assertEqual(fn(r"C:\temp\act 2023.pdf", (".pdf",)), "act_2023.pdf")

    def test_sanitize_rejects_disallowed_extension(self):
        fn = self.ns["sanitize_upload_filename"]
        with self.assertRaises(self.HTTPException) as ctx:
            fn("shell.exe", (".pdf",))
        self.assertEqual(ctx.exception.status_code, 400)

    def test_sanitize_rejects_empty_filename(self):
        fn = self.ns["sanitize_upload_filename"]
        with self.assertRaises(self.HTTPException):
            fn("   ", (".pdf",))

    def test_validate_query_rejects_empty_and_oversized(self):
        fn = self.ns["validate_query_text"]
        self.assertEqual(fn("  Article 21  "), "Article 21")
        with self.assertRaises(self.HTTPException):
            fn("a")
        with self.assertRaises(self.HTTPException):
            fn("x" * 2005)
        with self.assertRaises(self.HTTPException):
            fn(12345)

    def test_allowed_origins_defaults_and_custom(self):
        fn = self.ns["get_allowed_origins"]
        old = os.environ.pop("ALLOWED_ORIGINS", None)
        try:
            self.assertEqual(fn(), ["http://localhost:3005", "http://127.0.0.1:3005"])
            os.environ["ALLOWED_ORIGINS"] = "https://example.com/, https://app.example.com"
            self.assertEqual(fn(), ["https://example.com", "https://app.example.com"])
        finally:
            if old is None:
                os.environ.pop("ALLOWED_ORIGINS", None)
            else:
                os.environ["ALLOWED_ORIGINS"] = old


class TestExtractJsonHelper(unittest.TestCase):
    def setUp(self):
        import json

        self.ns = {"json": json, "re": re}
        src = _load_backend_helpers()
        m = re.search(r"(def extract_json\(.*?\n(?:    .*\n|\n)+)", src)
        self.assertIsNotNone(m)
        exec(m.group(1), self.ns)

    def test_extracts_plain_fenced_and_prose_wrapped_json(self):
        fn = self.ns["extract_json"]
        self.assertEqual(fn('{"a": 1}'), {"a": 1})
        self.assertEqual(fn('```json\n{"title": "BNS"}\n```'), {"title": "BNS"})
        self.assertEqual(fn('Here is the result:\n{"ok": true}\nThank you.'), {"ok": True})


if __name__ == "__main__":
    unittest.main()
