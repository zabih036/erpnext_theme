"""Read and check the real Frappe asset URLs without importing Frappe."""

import json
import sys
from hashlib import sha256
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from saas_theme import assets, late_styles

PUBLIC = assets.PUBLIC
PREFIX = "/assets/saas_theme/"


def source_files():
    """Generated CSS is verified separately from the editable source inventory."""
    for file in PUBLIC.rglob("*"):
        if file.suffix in {".css", ".js"} and PUBLIC / "dist" not in file.parents:
            yield file


def theme_hooks(*, expand_sources=True, keep_versions=False):
    """Check actual cache keys. Expose source order to tests and built URLs to browsers."""
    if keep_versions and expand_sources:
        raise ValueError("Cache keys belong to served assets, not expanded sources")
    hooks = run_path(str(ROOT / "saas_theme/hooks.py"))

    def checked(url):
        path = urlsplit(url).path
        assert path.startswith(PREFIX), f"Unexpected asset URL {url}"
        asset = PUBLIC / path.removeprefix(PREFIX)
        expected = sha256(asset.read_bytes()).hexdigest()[:12]
        assert url == f"{path}?v={expected}", f"Wrong cache key for {path}"
        return url if keep_versions else path

    for key in ("app_include_css", "app_include_js", "web_include_css", "web_include_js"):
        value = hooks[key]
        hooks[key] = checked(value) if isinstance(value, str) else [checked(url) for url in value]
    if expand_sources:
        loader = PREFIX + late_styles.LOADER
        built = PREFIX + late_styles.OUTPUTS[late_styles.LOADER]
        hooks["app_include_js"] = [loader if path == built else path for path in hooks["app_include_js"]]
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
    hooks = theme_hooks(expand_sources=False)
    if PREFIX + late_styles.OUTPUTS[late_styles.LOADER] not in hooks["app_include_js"]:
        raise SystemExit("Missing or stale late styles. Run bench build --app saas_theme.")
    actual = hooks["app_include_css"]
    if actual != expected:
        missing = [path for path in expected if path not in actual]
        raise SystemExit(f"Missing or stale Desk CSS {missing}. Run bench build --app saas_theme.")
    print(f"Verified {len(actual)} initial Desk style links and both late bundles and loaders.")


if __name__ == "__main__":
    if "--desk-urls" in sys.argv:
        hooks = theme_hooks(expand_sources=False, keep_versions=True)
        print(json.dumps({kind: hooks["app_include_" + kind] for kind in ("css", "js")}))
    elif "--verify-build" in sys.argv:
        verify_build()
    else:
        hooks = theme_hooks(expand_sources="--sources" in sys.argv)
        paths = {
            kind: [url.removeprefix(PREFIX) for url in hooks["app_include_" + kind]]
            for kind in ("css", "js")
        }
        if "--late-css" in sys.argv:
            # An inline <style> fixture cannot use @import after other rules.
            built = late_styles.OUTPUTS[late_styles.LOADER] in paths["js"]
            paths["late"] = {
                index: (PUBLIC / late_styles.OUTPUTS[index]).read_text() if built
                else late_styles.bundle(PUBLIC, index).decode()
                for index in late_styles.INDEXES
            }
        print(json.dumps(paths))
