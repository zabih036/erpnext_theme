#!/usr/bin/env python3
"""Home-style native Workspace/Dashboard v2 contract (Frappe-independent)."""
from __future__ import annotations

from theme_assets import theme_hooks
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "saas_theme" / "public"
HOOKS = ROOT / "saas_theme" / "hooks.py"
ARCH = ROOT / "scripts" / "validate_theme_architecture.py"
WS_STYLE = "workspaces/cards.css"
DV_STYLE = "dashboard/cards.css"
WS_SCRIPT = "workspaces/cards.js"
DV_SCRIPT = "dashboard/cards.js"
ASSET_ROOT = "/assets/saas_theme/"


def check_css(name: str, scope: str, component: str, featured: str) -> None:
    css = (PUBLIC / name).read_text(encoding="utf-8")
    no_comments = re.sub(r"/\*[\s\S]*?\*/", "", css)
    assert no_comments.count("{") == no_comments.count("}"), name + " unbalanced CSS"
    assert no_comments.count("(") == no_comments.count(")"), name + " unbalanced CSS functions"
    selectors = [line.strip() for line in re.findall(r"([^{}]+)\{", no_comments)]
    assert len(selectors) > 35
    for selector in selectors:
        if selector.startswith(("@media", "@container")):
            continue
        assert scope in selector, f"Style leak outside {name}: {selector}"
    for marker in (
        component, featured, ".widget.number-widget-box",
        ".widget.dashboard-widget-box", ".widget-title", ".widget-body",
        ".widget-control", ".number", ".card-stats", ".percentage-stat-area",
        "font-variant-numeric: tabular-nums",
        "align-items: flex-start", "text-align: start",
        "position: relative", "pointer-events: none !important",
        "clip-path: circle(155%", "background: #1762ca !important",
        "@media (hover: none)", "@media (max-width: 767px)",
        "@media (prefers-reduced-motion: reduce)",
        '[data-theme="dark"]', '[dir="rtl"]',
    ):
        assert marker in no_comments, f"{name} missing {marker}"
    # Do not touch custom Home, Frappe dynamic series values or route handling.
    for forbidden in (
        ".st-home-dashboard", ".form-layout", ".list-view-container",
        ".dataset-0", ".dataset-1", "frappe.set_route(",
        "frappe.call(", "overflow: hidden !important;",
    ):
        assert forbidden not in no_comments, f"{name} contains {forbidden}"


def check_js(name: str, scope: str, sentinel: str) -> None:
    js = (PUBLIC / name).read_text(encoding="utf-8")
    for part in (
        sentinel, scope, "MutationObserver", "aria-hidden",
        "node.isConnected", "getClientRects().length",
        "page-change.", "frappe.after_ajax",
        "deco", "currentRoot()", "if (timer !== null)",
        "data", # decorative variant is metadata, never a backend request
    ):
        assert part in js, f"{name} missing lifecycle / duplicate guard: {part}"
    for forbidden in (
        "frappe.call(", "frappe.xcall(", "frappe.set_route(",
        "frappe.route_options", "prototype.", ".removeChild(",
        "fetch(", "localStorage.", "window.open(", "addEventListener(\"click\"",
    ):
        assert forbidden not in js, f"{name} modifies Frappe navigation/data: {forbidden}"


def main() -> None:
    check_css(WS_STYLE, '[data-page-route="Workspaces"]',
              "st-ws-kpi-v2", "st-ws-kpi-featured")
    check_css(DV_STYLE, "#page-dashboard-view .dashboard",
              "st-dv-kpi-v2", "st-dv-kpi-featured")
    check_js(WS_SCRIPT, '[data-page-route="Workspaces"]',
             "__st_workspace_card_design_v2__")
    check_js(DV_SCRIPT, "#page-dashboard-view .dashboard",
             "__st_dashboard_view_design_v2__")


    # Regression: the live Frappe v16 dashboard-view/Accounts page renders
    # #page-dashboard-view .dashboard > .dashboard-graph > .widget-group.
    # Neither .dashboard-view nor .dashboard-page exists in the real browser.
    dashboard_css = (PUBLIC / DV_STYLE).read_text(encoding="utf-8")
    dashboard_js = (PUBLIC / DV_SCRIPT).read_text(encoding="utf-8")
    workspace_css = (PUBLIC / WS_STYLE).read_text(encoding="utf-8")
    assert ".dashboard-page .dashboard-view" not in dashboard_css
    assert "#page-dashboard-view .dashboard" in dashboard_css
    assert ".dashboard-graph > .widget-group:first-child" in dashboard_css
    assert 'const ROOT = "#page-dashboard-view .dashboard";' in dashboard_js
    assert 'route[0] !== "dashboard-view"' in dashboard_js
    assert 'widget.dashboard-widget-box' in dashboard_js
    assert "height: 120px !important;" in workspace_css
    assert "height: 60px !important;" in workspace_css
    assert "height: 100% !important;" not in workspace_css
    assert ".widget.number-widget-box:not(.st-dv-kpi-v2)" in dashboard_css
    assert ".widget.dashboard-widget-box:not(.st-dv-chart-v2)" in dashboard_css
    assert '.report-summary > .summary-item' in dashboard_css
    assert '.report-summary[style*="display: none"]' in dashboard_css
    assert '.report-summary[style*="display:none"]' in dashboard_css
    assert "display: none !important;" in dashboard_css

    variables = theme_hooks()
    css = variables["app_include_css"]
    js = variables["app_include_js"]
    expected_css = [
        ASSET_ROOT + WS_STYLE,
        ASSET_ROOT + DV_STYLE,
        ASSET_ROOT + "navigation/sidebar.css",
    ]
    expected_js = [
        ASSET_ROOT + DV_SCRIPT,
        ASSET_ROOT + "navigation/sidebar.js",
    ]
    assert css[-9:-6] == expected_css, "Native design rules must remain ahead of final header polish"
    assert js[-3:-1] == expected_js, "Native controllers remain ahead of Desk header search owner"
    assert js[-1] == ASSET_ROOT + "navigation/header_search.js"
    assert all(css.count(path) == 1 for path in expected_css)
    assert all(js.count(path) == 1 for path in expected_js)
    assert css.index(ASSET_ROOT + "workspaces/widgets.css") < len(css) - 2
    assert css.index(ASSET_ROOT + "dashboard/widgets.css") < len(css) - 2
    assert css.index(ASSET_ROOT + "home/overview.css") < len(css) - 9
    assert ASSET_ROOT + WS_SCRIPT in js

    arch = ARCH.read_text(encoding="utf-8")
    for name in (WS_STYLE, DV_STYLE, WS_SCRIPT, DV_SCRIPT):
        assert name in arch, "Architecture is missing " + name
    print("Home-style native design v2: separate scope, CSS priority, JS lifecycle,"
          " RTL, dark/mobile and preserved Frappe ownership.")


if __name__ == "__main__":
    main()
