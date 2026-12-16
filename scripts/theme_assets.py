"""Read and check the real Frappe asset URLs without importing Frappe."""

import json
import sys
from hashlib import sha256
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from saas_theme import assets

PUBLIC = assets.PUBLIC
PREFIX = "/assets/saas_theme/"


def source_files():
    """Generated CSS is verified separately from the editable source inventory."""
    for file in PUBLIC.rglob("*"):
        if file.suffix in {".css", ".js"} and PUBLIC / "dist" not in file.parents:
            yield file


def theme_hooks(*, expand_css=True):
    """Check actual cache keys. Expose source order to tests and built URLs to browsers."""
    hooks = run_path(str(ROOT / "saas_theme/hooks.py"))

    def checked(url):
        path = urlsplit(url).path
        assert path.startswith(PREFIX), f"Unexpected asset URL {url}"
        asset = PUBLIC / path.removeprefix(PREFIX)
        expected = sha256(asset.read_bytes()).hexdigest()[:12]
        assert url == f"{path}?v={expected}", f"Wrong cache key for {path}"
        return path

    for key in ("app_include_css", "app_include_js", "web_include_css", "web_include_js"):
        value = hooks[key]
        hooks[key] = checked(value) if isinstance(value, str) else [checked(url) for url in value]
    if expand_css:
        groups = {
            PREFIX + assets.group_path(name): [PREFIX + path for path in paths]
            for name, paths in assets.STYLE_GROUPS.items() if len(paths) > 1
        }
        hooks["app_include_css"] = [
            path for url in hooks["app_include_css"] for path in groups.get(url, [url])
        ]
    return hooks


def verify_build():
    expected = [
        PREFIX + (assets.group_path(name) if len(paths) > 1 else paths[0])
        for name, paths in assets.STYLE_GROUPS.items()
    ]
    actual = theme_hooks(expand_css=False)["app_include_css"]
    if actual != expected:
        missing = [path for path in expected if path not in actual]
        raise SystemExit(f"Missing or stale Desk CSS {missing}. Run bench build --app saas_theme.")
    print(f"Verified {len(actual)} Desk stylesheet links including the movable links.")


if __name__ == "__main__":
    if "--verify-build" in sys.argv:
        verify_build()
    else:
        hooks = theme_hooks(expand_css="--sources" in sys.argv)
        print(json.dumps({
            kind: [url.removeprefix(PREFIX) for url in hooks["app_include_" + kind]]
            for kind in ("css", "js")
        }))
