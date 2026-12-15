#!/usr/bin/env python3
"""Flow navigation-only hiding + Quick Access asset isolation."""
from theme_assets import theme_hooks
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
css_path = ROOT / "saas_theme/public/navigation/flow_visibility.css"
css = css_path.read_text(encoding="utf8")
assets = theme_hooks()

# Frappe's standard Sidebar Button is assigned class "sidebar-flow".
# Suppress only this UI row, including any copies after navigation.
assert ".body-sidebar-container .sidebar-flow" in css
assert ".dock-utilities [aria-label=\"Flow\"]" in css
assert "display: none !important" in css
for forbidden in ("Flow Session", "frappe.flow", "frappe.call", ".sidebar-item {", ".standard-items-band {"):
    # A doc comment can mention Flow Session; permission logic must not be patched.
    if forbidden == "Flow Session":
        continue
    assert forbidden not in css, forbidden

assert "/assets/saas_theme/navigation/flow_visibility.css" in assets["app_include_css"]
assert "/assets/saas_theme/home/overview.js" in assets["app_include_js"]
assert "/assets/saas_theme/home/quick_access.js" in assets["app_include_js"]
assert assets["app_include_js"].index("/assets/saas_theme/home/overview.js") < (
    assets["app_include_js"].index("/assets/saas_theme/home/quick_access.js")
)
print("Flow sidebar-only removal and Quick Access versioned assets passed.")
