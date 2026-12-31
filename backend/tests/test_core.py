"""Core unit tests for Autonomous Multi-Agent AI Assistant."""
import unittest
from backend.memory.embeddings import cosine_similarity
from backend.memory.long_term import contains_sensitive_data
from backend.tools.permissions import tool_permissions


class TestCoreFunctionality(unittest.TestCase):
    def test_cosine_similarity(self):
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [1.0, 0.0]), 1.0)
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [0.0, 1.0]), 0.0)
        self.assertEqual(cosine_similarity([], [1.0]), 0.0)

    def test_sensitive_data_detection(self):
        self.assertTrue(contains_sensitive_data("api_key=sk-1234567890abcdefghij12345"))
        self.assertTrue(contains_sensitive_data("password: mysecretpassword"))
        self.assertFalse(contains_sensitive_data("My preferred programming language is Python."))

    def test_workspace_path_sandboxing(self):
        safe = tool_permissions.resolve_safe_path("reports/study_plan.md")
        self.assertTrue(str(safe).endswith("study_plan.md"))
        with self.assertRaises(PermissionError):
            tool_permissions.resolve_safe_path("../../Windows/System32/drivers/etc/hosts")

    def test_destructive_tool_requires_approval(self):
        self.assertTrue(tool_permissions.requires_approval("delete_file"))
        self.assertFalse(tool_permissions.requires_approval("calculate"))


if __name__ == "__main__":
    unittest.main()
