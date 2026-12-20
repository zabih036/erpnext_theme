#!/usr/bin/env python3
"""Check dynamic asset paths, occurrence counts, order and reachability."""

import re
from theme_assets import PUBLIC, PREFIX, source_files, theme_hooks

PRIORITY = {"overlays/priority.css", "forms/tabs.css"}
LATE_LOADERS = {
    "core/late_assets.js": [
        "core/stability.css?v=4",
        "core/stability.js?v=2",
        "navigation/profile.js?v=1",
        "grids/child_table.css?v=2",
        "grids/child_table.js?v=1",
        "inputs/checkbox_state.css?v=2",
        "navigation/inline_search.css?v=1",
        "reports/filters.css?v=2",
        "navigation/inline_search.js?v=1",
        "navigation/search_results.js?v=2",
    ],
    "grids/inline_link_loader.js": ["grids/inline_link.css?v=5", "grids/inline_link.js?v=5"],
    # The existing-link and new-link branches must agree.
    "navigation/search_results.js": ["core/search_filters.css?v=2", "core/search_filters.css?v=2"],
    # Move the hook link to the end, inserting it only if missing.
    "core/interactions.js": ["overlays/priority.css?v=14", "forms/tabs.css?v=2"],
}
URL = re.compile(r"/assets/saas_theme/([\w./-]+\.(?:css|js)(?:\?[^'\x22\s]+)?)")


def validate():
    hooks = theme_hooks()
    direct = {url.removeprefix(PREFIX) for url in hooks["app_include_css"] + hooks["app_include_js"]}
    targets = {}
    for source in source_files():
        if source.suffix != ".js":
            continue
        name = source.relative_to(PUBLIC).as_posix()
        urls = URL.findall(source.read_text())
        assert urls == LATE_LOADERS.get(name, []), f"Unexpected loader order or URLs in {name}: {urls}"
        for url in urls:
            target = url.split("?")[0]
            assert (PUBLIC / target).is_file(), f"Missing asset {target}"
            assert targets.setdefault(target, name) == name, f"Duplicate loader for {target}"
    assert direct.intersection(targets) == PRIORITY, "Unexpected direct/late overlap"
    for loader in LATE_LOADERS:
        seen = set()
        while loader not in direct:
            assert loader in targets and loader not in seen, f"Unreachable loader {loader}"
            seen.add(loader)
            loader = targets[loader]
    print(f"Validated {len(targets)} late assets and final stylesheet placement.")


if __name__ == "__main__":
    validate()
