#!/usr/bin/env python3
"""Check the protected Phase 3/4 payloads against Git blobs from main (1a2bf91).

Whole bundle hashes include the original ordered blocks and separators.
Rebaseline only the audited grid scroll, form tabs, inline Link compatibility and report label payloads.
The control stylesheet includes the cache correction already on main.
Runtime URLs, injection order and event behavior are independently tested.
"""

from hashlib import sha1
from theme_assets import PUBLIC, late_styles

PROTECTED = {
    "overlays/popups.css": "b66a0d4331b8decd856ae5e8a55b5eafeca6c7cc",
    "overlays/stacking.css": "badddfae4c683c2ceade2e739c4b0750341d98ab",
    "core/stability.css": "0e5a79be451cf6dc9ba314cd3b9aaa628c009bab",
    "core/stability.js": "0e284666833deacfcc89de542ddeea84b03fbf1c",
    "navigation/profile.js": "65ad6b740bf1e0f998a08839f7e63230a27a08d5",
    "grids/child_table.css": "8faba13e83ae9a32c360bf4a4631a6ea7efd099c",
    "grids/child_table.js": "ad69b9f221e1b677316b1f76cbdf64747b492fed",
    "inputs/checkbox_state.css": "d45ea14d828fcb6497536c12820e59ac689c7885",
    "navigation/inline_search.js": "0fa63c219569f407dc11ec8cd2e89e747dca51be",
    "core/search_filters.css": "1df7506690a3216642dd4aa2029120a35043fa84",
    "navigation/search_results.js": "78e2fd7f965ede4bd6d06c6426626f6c4174ffe2",
    "grids/inline_link.css": "be981b6831b2465fe835ab8387d52bdcab63b48e",
    "grids/inline_link.js": "f33bd77b0b6df8280bd0dd3ff4a13dff4317279e",
    "grids/editor_sections.css": "6b8abe5ebb533adf03047bea0b1ee55abc806d4b",
    "overlays/priority.css": "d6115f063b3b344168369cea15a107107e8bb245",
}


def part(path, start, end):
    content = (PUBLIC / path).read_bytes()
    return content[content.index(start):content.index(end, content.index(start))]


def original_payload(name):
    """Restore original boundaries for moved sections before hashing."""
    if name in late_styles.INDEXES:
        return late_styles.bundle(PUBLIC, name)
    data = (PUBLIC / name).read_bytes()
    if name == "overlays/priority.css":
        return data + b"\n" + (PUBLIC / "forms/tabs.css").read_bytes() + b"\n"
    if name == "grids/inline_link.css":
        return data.replace(b"grids/inline_link.js", b"inline_grid_link_popup_anchor_v5.js")
    if name == "grids/editor_sections.css":
        return data.replace(b"grids/editor.js", b"interaction_finish_v2.js")
    if name == "overlays/stacking.css":
        return data.replace(b"the earlier stacking rules", b"overlay_stacking_fix.css")
    if name == "inputs/checkbox_state.css":
        return b"\n".join([data, (PUBLIC / "navigation/inline_search.css").read_bytes(),
                           (PUBLIC / "reports/filters.css").read_bytes()])
    if name == "navigation/inline_search.js":
        checks = part("inputs/checks.js", b"\tfunction repair_check_control", b"\ttheme.checkFields =")
        grid = part("reports/filters.js", b"\tfunction repair_report_filter_grid", b"\t// Frappe DataTable")
        imports = part(name, b"\tconst { repair_checkboxes }", b"\tfunction refresh(")
        return data.replace(imports, checks + grid)
    if name == "navigation/search_results.js":
        filters = part("reports/filters.js", b"\t// Frappe DataTable", b"\ttheme.reportFilters =")
        imports = part(name, b"\tconst { repair_report_filter_row }", b"\tfunction refresh(")
        data = data.replace(imports, filters)
        return data.replace(b"/core/search_filters.css?v=2", b"/css/search_report_refinements.css?v=1")
    return data


def main():
    for name, expected in PROTECTED.items():
        data = original_payload(name)
        digest = sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
        assert digest == expected, f"Protected payload changed: {name} ({digest})"
    print(f"Verified {len(PROTECTED)} protected asset payloads.")


if __name__ == "__main__":
    main()
