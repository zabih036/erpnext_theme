#!/usr/bin/env python3
"""Run the repository's structural checks and feature regressions from any directory."""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"


def test_files(browser=False):
    for path in sorted(SCRIPTS.glob("test_*")):
        if path.suffix in {".py", ".js"} and (browser or not path.name.endswith("_browser.js")):
            yield path


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", action="store_true", help="Include the Chromium integration tests")
    args = parser.parse_args()
    if args.browser and not os.environ.get("CHROME_BIN"):
        chrome = shutil.which("google-chrome") or shutil.which("chromium")
        if not chrome:
            parser.error("Set CHROME_BIN to a Chromium executable")
        os.environ["CHROME_BIN"] = chrome

    if args.browser:
        # Exercise the same physical CSS links that a completed Bench build serves.
        from theme_assets import assets, verify_build

        assets.write_stylesheets()
        verify_build()

    run(sys.executable, "-m", "compileall", "-q", "saas_theme", "scripts")
    run("bash", "-n", "scripts/check_theme_deployment.sh")
    for script in sorted(SCRIPTS.glob("validate_*.py")):
        run(sys.executable, script)
    run(sys.executable, "scripts/audit_runtime_asset_references.py")

    # Compile each script separately, as the browser would, without running it.
    run("node", "-e", """
        const fs = require("node:fs");
        const vm = require("node:vm");
        for (const filename of process.argv.slice(1)) {
            new vm.Script(fs.readFileSync(filename, "utf8"), { filename });
        }
    """, *sorted((ROOT / "saas_theme/public").rglob("*.js")), *sorted(SCRIPTS.glob("*.js")))

    tests = list(test_files(args.browser))
    for path in tests:
        print(f"Running {path.name}", flush=True)
        run(sys.executable if path.suffix == ".py" else "node", path)
    print(f"All {len(tests)} feature test scripts passed.")
    if not args.browser:
        print("Browser tests excluded. Use --browser for the complete suite.")


if __name__ == "__main__":
    main()
