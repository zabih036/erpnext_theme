"""Read actual Frappe asset URLs without importing Frappe or parsing Python source."""

from hashlib import sha256
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "saas_theme/public"
PREFIX = "/assets/saas_theme/"


def theme_hooks():
    """Verify content hashes before returning cache-independent hook paths."""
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
    return hooks


if __name__ == "__main__":
    import json

    hooks = theme_hooks()
    print(json.dumps({
        kind: [url.removeprefix(PREFIX) for url in hooks["app_include_" + kind]]
        for kind in ("css", "js")
    }))
