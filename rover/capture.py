"""Take photos on the car.

    python -m rover.capture            # one pair right away, uploaded (or queued if offline)
    python -m rover.capture --enter    # a pair each time you press Enter; q + Enter to quit

Don't run this while the agent service is running: a ZED camera can only be opened by one program.
Stop the service first (sudo systemctl stop cropsager-rover).
"""

from __future__ import annotations

import argparse
import logging

from .agent import Rover, setup_logging
from .config import ConfigError, load

log = logging.getLogger("rover.capture")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Take a photo pair and upload it")
    ap.add_argument("--config")
    ap.add_argument("--enter", action="store_true", help="take a pair each time Enter is pressed")
    args = ap.parse_args(argv)
    setup_logging()
    try:
        cfg = load(args.config)
    except ConfigError as e:
        log.error("%s", e)
        return 2
    rover = Rover(cfg)
    rover.cameras.open()
    try:
        # Anything left from earlier runs goes first.
        rover.outbox.flush(rover.client)
        if not args.enter:
            meta = rover.take()
            return 0 if meta["uploaded"] else 1
        print("Press Enter to take photos, or q then Enter to quit.")
        while True:
            if input().strip().lower() in ("q", "quit", "exit"):
                return 0
            rover.take()
    except (KeyboardInterrupt, EOFError):
        return 0
    finally:
        rover.cameras.close()


if __name__ == "__main__":
    raise SystemExit(main())
