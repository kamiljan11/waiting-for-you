"""Example source: puts a card on the "Waiting for you" panel while a disk is almost full.

Run it from time to time (cron, Task Scheduler, launchd). Python standard library only.
The panel shows every JSON file in the inbox folder; deleting the file takes the card away.
"""

import argparse
import json
import os
import shutil
from pathlib import Path


def inbox() -> Path:
    claude = os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude"
    return Path(claude) / "waiting-for-you" / "inbox"


def card(disk: str, free_percent: int) -> dict:
    return {
        "title": "The disk is almost full. Shall we make room?",
        "about": f"Only {free_percent}% of the disk that holds {disk} is free.",
        "why": "When it is full, programs can no longer save your files.",
        "options": [
            {"choice": "Show me what is big", "effect": "Claude lists the biggest folders and deletes nothing."},
            {"choice": "Leave it", "effect": "The card comes back when the number changes."},
        ],
        "recommend": {"choice": "Show me what is big", "reason": "Looking costs nothing."},
        "from": "disk check",
        "urgent": free_percent < 3,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--disk", default=str(Path.home()), help="any folder on the disk to check")
    parser.add_argument("--limit", type=int, default=10, help="card below this many percent free")
    parser.add_argument("--inbox", type=Path, default=inbox())
    args = parser.parse_args()

    usage = shutil.disk_usage(args.disk)
    free_percent = int(usage.free * 100 / usage.total)
    target = args.inbox / "disk-space.json"
    if free_percent >= args.limit:
        target.unlink(missing_ok=True)
        return
    args.inbox.mkdir(parents=True, exist_ok=True)
    # Written beside and then renamed, so that the panel never reads half a file.
    draft = target.with_suffix(".tmp")
    draft.write_text(json.dumps(card(args.disk, free_percent), ensure_ascii=False, indent=2), encoding="utf-8")
    draft.replace(target)


if __name__ == "__main__":
    main()
