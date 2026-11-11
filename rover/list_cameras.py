"""Print the serial number and model of each connected ZED camera, to fill in config.yaml.

    python -m rover.list_cameras
"""

from __future__ import annotations

import sys


def main() -> int:
    try:
        import pyzed.sl as sl
    except ImportError:
        print("pyzed is not installed. Install the ZED SDK, then run its get_python_api.py (see rover/README.md).")
        return 1
    devices = sl.Camera.get_device_list()
    if not devices:
        print("No ZED camera found. Check the USB 3 cables (blue ports, no hub) and run ZED_Explorer to test.")
        return 1
    print(f"{len(devices)} ZED camera(s):")
    for d in devices:
        print(f"  serial {d.serial_number}  model {d.camera_model}  state {d.camera_state}  path {d.path}")
    print("\nCover one lens, or unplug one camera, to see which serial is which, then set")
    print("weed_camera_serial and leaf_camera_serial in rover/config.yaml.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
