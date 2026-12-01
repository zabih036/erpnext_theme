#!/usr/bin/env python3
"""Contract test for Page-only professional canvas against late theme layers.

The global precision.css forces the Frappe page stack to opaque white
with !important, later in asset order. This test protects the required
higher-specificity override and intentionally narrow Frappe Page scope.
"""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
css = (ROOT / "saas_theme/public/css/custom_page_design.css").read_text(encoding="utf8")
precision = (ROOT / "saas_theme/public/css/precision.css").read_text(encoding="utf8")
hooks = ast.parse((ROOT / "saas_theme/hooks.py").read_text(encoding="utf8"))
assets = {}
for node in hooks.body:
    if isinstance(node, ast.Assign):
        for target in node.targets:
            if isinstance(target, ast.Name) and target.id in ("app_include_css", "app_include_js"):
                assets[target.id] = ast.literal_eval(node.value)

assert "background-color: #FFFFFF !important;" in precision, (
    "Recheck the global late precision background contract if it changes"
)
assert "body .page-container.st-themed-custom-page {" in css
canvas = css.split(
    "body .page-container.st-themed-custom-page {", 1
)[-1].split("}", 1)[0]
# First occurrence is v3's higher-specificity override, not the weak
# v1 .page-container.st-themed-custom-page rule.
assert "--stcp-bg: #f7f9fc;" in canvas
assert "background-color: var(--stcp-bg) !important;" in canvas
assert "radial-gradient(" in canvas and "linear-gradient(" in canvas

assert "body .page-container.st-themed-custom-page :is(" in css
assert "background-color: transparent !important;" in css
assert "background-image: none !important;" in css

for token in (
    ".stcp-section-surface {",
    ".stcp-hero-surface {",
    ".stcp-dashboard-content {",
    ".stcp-section-surface .stcp-metric-card",
    "margin-block: 0 20px !important;",
    "box-shadow: var(--stcp-shadow) !important;",
    "border-radius: 16px !important;",
    ".stcp-hero-surface .stcp-actions",
    '[data-theme="dark"] body .page-container.st-themed-custom-page',
    "@media (max-width: 900px)",
    "@media (max-width: 600px)",
    "@media print",
    "break-inside: avoid;",
):
    assert token in css, "Missing scoped professional Page surface rule: " + token

assert (
    "/assets/saas_theme/css/custom_page_design.css?v=3"
    in assets["app_include_css"]
)
assert (
    "/assets/saas_theme/js/custom_page_scope.js?v=3"
    in assets["app_include_js"]
)

# Preserve protected theme order: forms, lists, report view and workspace
# CSS can stay in place. This upgrade only versions the same Page assets.
for retained in (
    "/assets/saas_theme/css/report_and_form_shell.css?v=3",
    "/assets/saas_theme/css/workspace_dashboard.css?v=1",
    "/assets/saas_theme/css/rtl_dashboard_cards.css?v=3",
):
    assert retained in assets["app_include_css"]

print(
    "Custom Page gradient canvas overrides late global backgrounds, "
    "uses non-nested section/hero surfaces, and preserves dark/RTL/mobile/print scope."
)
