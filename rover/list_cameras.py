"""Print the serial number and model of each connected ZED camera, to fill in config.yaml.

    python3 -m rover.list_cameras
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
        print("No ZED camera found. Plug it straight into a Jetson USB 3 port (not the car's hub) and try again.")
        return 1
    print(f"{len(devices)} ZED camera(s):")
    slow = 0
    for d in devices:
        print(f"  serial {d.serial_number}  model {d.camera_model}  state {d.camera_state}  path {d.path}")
        if d.serial_number == 0:
            slow += 1
            print("    WARNING: serial 0 means this camera is connected at USB 2 speed only. Use a USB 3 cable")
            print("    and a USB 3 port on the Jetson (straight in, not through the car's hub), then run this again.")
    print("\nPut each camera in rover/config.yaml by its serial, for example:")
    print("  cameras:\n    - {role: weed, serial: 12345678}")
    print("Cover one lens, or unplug one camera, to see which serial is which.")
    return 1 if slow else 0


if __name__ == "__main__":
    sys.exit(main())
