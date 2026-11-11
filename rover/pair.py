"""Print a one-time code to link a phone to this rover (valid 10 minutes).

    python -m rover.pair

Open CropSager in the app, tap "Link this phone" and type the code. It works once.
"""

from __future__ import annotations

import sys

from .client import BackendError, Client, UploadRejected
from .config import ConfigError, load


def main(argv: list[str] | None = None) -> int:
    try:
        cfg = load(argv[0] if argv else None)
        data = Client(cfg).pair()
    except (ConfigError, BackendError, UploadRejected) as e:
        print(f"Could not get a code: {e}")
        return 1
    minutes = int(data.get("expiresInSeconds", 600)) // 60
    print(f"\n    Link code:  {data['code']}\n\nType it in the app under CropSager. It works once, for {minutes} minutes.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
