"""Run all data loading steps in order.

Usage (from data-pipeline/ directory):
    python load/run_all.py
"""
import subprocess
import sys
import os
import time

STEPS = [
    ("01_schema.py",         "Create schema"),
    ("02_load_zones.py",     "Load zones"),
    ("03_load_trips.py",     "Load trips (this may take 10-30 min for full dataset)"),
    ("04_load_daily_stats.py","Load daily stats"),
    ("05_load_anomalies.py", "Detect and load anomalies"),
]

# Script dir is data-pipeline/load/
LOAD_DIR = os.path.join(os.path.dirname(__file__))


def main():
    total_start = time.time()
    for script, label in STEPS:
        script_path = os.path.join(LOAD_DIR, script)
        print(f"\n{'='*60}")
        print(f"Step: {label}")
        print(f"{'='*60}")
        start = time.time()
        result = subprocess.run([sys.executable, script_path])
        elapsed = time.time() - start
        if result.returncode != 0:
            print(f"\nFailed: {script} (exit code {result.returncode})")
            sys.exit(result.returncode)
        print(f"  Completed in {elapsed:.1f}s")

    total_elapsed = time.time() - total_start
    print(f"\n{'='*60}")
    print(f"All steps complete in {total_elapsed:.1f}s")
    print(f"{'='*60}")


if __name__ == "__main__":
    main()
