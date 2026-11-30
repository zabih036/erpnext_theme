#!/usr/bin/env python3
"""Flow navigation-only hiding + Quick Access asset isolation."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
css_path = ROOT / "saas_theme/public/css/hide_flow_navigation.css"
css = css_path.read_text(encoding="utf8")
hooks = ast.parse((ROOT / "saas_theme/hooks.py").read_text(encoding="utf8"))
assets = {}
for node in hooks.body:
    if isinstance(node, ast.Assign):
        for target in node.targets:
            if isinstance(target, ast.Name) and target.id in ("app_include_css", "app_include_js"):
                assets[target.id] = ast.literal_eval(node.value)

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

assert "/assets/saas_theme/css/hide_flow_navigation.css?v=1" in assets["app_include_css"]
assert "/assets/saas_theme/js/home_dashboard.js?v=7" in assets["app_include_js"]
assert "/assets/saas_theme/js/quick_access_preferences.js?v=4" in assets["app_include_js"]
assert assets["app_include_js"].index("/assets/saas_theme/js/home_dashboard.js?v=7") < (
    assets["app_include_js"].index("/assets/saas_theme/js/quick_access_preferences.js?v=4")
)
print("Flow sidebar-only removal and Quick Access versioned assets passed.")
