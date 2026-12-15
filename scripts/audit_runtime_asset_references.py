#!/usr/bin/env python3
"""Trace reachable assets from hooks and login, ignoring docs, tests and disconnected cycles."""

from theme_assets import PUBLIC, ROOT, PREFIX, theme_hooks
from validate_theme_late_loaders import URL


def audit():
    hooks = theme_hooks()
    urls = hooks["app_include_css"] + hooks["app_include_js"] + hooks["web_include_js"] + [hooks["web_include_css"]]
    pending = [url.removeprefix(PREFIX) for url in urls]
    for template in (ROOT / "saas_theme/www").rglob("*"):
        if template.suffix in {".html", ".py"}:
            pending.extend(URL.findall(template.read_text()))

    inventory = {f.relative_to(PUBLIC).as_posix() for f in PUBLIC.rglob("*") if f.suffix in {".css", ".js"}}
    seen = set()
    while pending:
        target = pending.pop().split("?")[0]
        if target in seen:
            continue
        assert target in inventory, f"Unresolved theme asset {target}"
        seen.add(target)
        pending.extend(URL.findall((PUBLIC / target).read_text()))
    assert inventory == seen, f"Unreachable assets: {sorted(inventory - seen)}"
    print(f"All {len(seen)} assets reachable from runtime entry points.")


if __name__ == "__main__":
    audit()
