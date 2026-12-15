#!/usr/bin/env python3
"""Regression contracts: Frappe native child-row selectors, mobile drawer, RTL menu."""
from theme_assets import theme_hooks
import re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
CSS=ROOT/"saas_theme/public"
JS=ROOT/"saas_theme/public"
def read(path): return path.read_text(encoding="utf-8")
def has_rule(src, selector, value):
    stripped=re.sub(r"/\*.*?\*/","",src,flags=re.S)
    return any(selector in m.group(1) and value in m.group(2)
               for m in re.finditer(r"([^{}]+)\{([^{}]*)\}",stripped,re.S))
def main():
    grid=read(CSS/"grids/selection.css")
    mobile=read(CSS/"navigation/mobile.css")
    mjs=read(JS/"navigation/mobile.js")
    brand=read(CSS/"desk/branding.css")
    bjs=read(JS/"desk/branding.js")
    late=read(JS/"core/late_assets.js")
    for token in (
        "row-check:not(.search)", "input.grid-row-check:not(.invisible)",
        "flex: 0 0 31px !important;", "width: 31px !important;",
        "flex: 0 0 40px !important;", "left: 31px !important;",
        "right: 31px !important;", "left: auto !important;",
        "right: 0 !important;", "position: sticky !important;",
        "input.grid-row-check:disabled", ":checked",
        "visibility: visible !important;",
    ):
        assert token in grid, f"missing Frappe-native row selection: {token}"
    assert has_rule(grid,".row-check:not(.search)","flex: 0 0 31px !important;")
    assert has_rule(grid,"input.grid-row-check:not(.invisible)","visibility: visible !important;")
    assert "onclick" not in grid and "Delete {0} rows" not in grid
    assert 'grids/child_table.css' in late

    for token in (
        'function ensure_mobile_navigation_toggle()', 
        'function make_mobile_navigation_toggle()',
        'function sync_mobile_navigation_toggle()',
        'function is_mobile_layout()',
        'sidebar.open?.()', 'sidebar.close?.()',
        'sidebar.apply_page_visibility?.()',
        'sidebar.page_allows_sidebar?.() !== false',
        'event.stopPropagation()',
        '"aria-expanded": expanded ? "true" : "false"',
        '".page-head:visible .page-head-content"',
        '".desktop-navbar:visible"',
        '"st-mobile-navigation-drawer"',
        'ensure_mobile_navigation_toggle();',
    ):
        assert token in mjs, f"missing mobile native Sidebar behavior: {token}"
    for token in (
        '@media screen and (max-width: 767px)',
        '.st-mobile-navigation-toggle',
        'z-index: 1250 !important;',
        'right: 0 !important;',
        'transform: translateX(102%) !important;',
        'right: min(86vw, 300px) !important;',
        'body-sidebar .st-sidebar-persist-toggle',
    ):
        assert token in mobile, f"missing visible mobile navigation: {token}"
    assert 'display: none !important;' in mobile  # desktop-only trigger hidden
    assert 'display: inline-flex !important;' in mobile  # mobile-only visible
    assert 'frappe.set_route(' not in mjs
    assert 'get_global_results' not in mjs

    for token in (
        'const rtl = document.documentElement?.dir === "rtl"',
        '"chevron-right" : "chevron-left"',
        'if (!sidebar || !$bottom.length) return;',
        'frappe.app?.sidebar?.toggle_width?.()',
    ):
        assert token in bjs, f"lost persistent collapse handling: {token}"
    assert 'if (!sidebar || !$bottom.length || frappe.is_mobile()) return;' not in bjs
    for token in (
        '.body-sidebar .st-sidebar-persist-toggle-label',
        'direction: rtl !important;',
        'display: flex !important;',
        'visibility: visible !important;',
    ):
        assert token in brand

    values = theme_hooks()
    for href in (
        '/assets/saas_theme/desk/branding.css',
        '/assets/saas_theme/grids/rows.css',
        '/assets/saas_theme/navigation/mobile.css',
        '/assets/saas_theme/desk/branding.js',
        '/assets/saas_theme/navigation/mobile.js',
        '/assets/saas_theme/navigation/theme_menu.js',
    ):
        arr=values["app_include_css"] if href.endswith(".css") else values["app_include_js"]
        assert arr.count(href)==1, href
    assert len(set(values["app_include_css"])) == len(values["app_include_css"])
    assert len(set(values["app_include_js"])) == len(values["app_include_js"])
    arch = read(ROOT / "scripts/validate_theme_architecture.py") + read(ROOT / "scripts/validate_theme_late_loaders.py")
    for tok in ("grids/child_table.css", "desk/branding.css",
                "navigation/mobile.css","desk/branding.js",
                "navigation/mobile.js","navigation/theme_menu.js"):
        assert tok in arch, f"architecture missing asset {tok}"
    print("Native grid row selection, mobile Desk drawer and RTL persistent menu contracts passed")

if __name__=="__main__":
    main()
