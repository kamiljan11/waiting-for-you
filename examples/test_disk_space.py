import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("disk_space.py")


class DiskSpace(unittest.TestCase):
    def test_card_comes_and_goes(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "inbox" / "disk-space.json"

            def run(limit: int) -> None:
                command = [sys.executable, str(SCRIPT), "--disk", folder, "--inbox", str(target.parent), "--limit", str(limit)]
                subprocess.run(command, check=True)

            run(101)
            card = json.loads(target.read_text(encoding="utf-8"))
            self.assertTrue(card["title"].endswith("?"))
            self.assertIn(card["recommend"]["choice"], [o["choice"] for o in card["options"]])
            self.assertEqual([p.name for p in target.parent.iterdir()], ["disk-space.json"])
            run(0)
            self.assertFalse(target.exists())


if __name__ == "__main__":
    unittest.main()
