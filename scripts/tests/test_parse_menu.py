import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[2] / "ops" / "parse_menu.py"
spec = importlib.util.spec_from_file_location("parse_menu", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ParseMenuTests(unittest.TestCase):
    def test_candidates_preserve_order_and_leave_refinement_to_operator(self):
        self.assertEqual(module.menu_candidates([
            {"rec_texts": ["  오늘의 식단  ", "", "제육\n볶음", "김치찌개"]},
            {"rec_texts": ["김치찌개"]},
        ]), {"items": ["오늘의 식단", "제육 볶음", "김치찌개", "김치찌개"]})

    def test_empty_result(self):
        self.assertEqual(module.menu_candidates([]), {"items": []})

    def test_missing_file_has_no_json_and_nonzero_exit(self):
        result = subprocess.run([sys.executable, str(SCRIPT), "/does-not-exist.png"], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "")
        self.assertIn("이미지 인식 실패", result.stderr)

    def test_native_and_python_logs_go_to_stderr(self):
        with tempfile.NamedTemporaryFile() as image:
            image.write(b"fixture")
            image.flush()
            program = f'''
import importlib.util, os
spec = importlib.util.spec_from_file_location("menu", {str(SCRIPT)!r})
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
def fake(path):
    print("model loading")
    os.write(1, b"native loading\\n")
    return {{"items": ["제육볶음"]}}
raise SystemExit(module.main([{image.name!r}], fake))
'''
            result = subprocess.run([sys.executable, "-c", program], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0)
            self.assertEqual(json.loads(result.stdout), {"items": ["제육볶음"]})
            self.assertIn("model loading", result.stderr)
            self.assertIn("native loading", result.stderr)

    def test_empty_file(self):
        with tempfile.NamedTemporaryFile() as image:
            result = subprocess.run([sys.executable, str(SCRIPT), image.name], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, "")


if __name__ == "__main__":
    unittest.main()
