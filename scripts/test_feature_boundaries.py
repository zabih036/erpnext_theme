"""Keep newly separated components out of foundation and unrelated surface files."""

from theme_assets import PUBLIC, assets

shared = {
    name: (PUBLIC / name).read_text()
    for group in assets.STYLE_GROUPS.values()
    for name in group if name.startswith("core/")
}
for owner, selector in {
    "forms/attachments.css": ".st-attach-card",
    "navigation/rail.css": ".st-workspace-rail",
    "navigation/user_menu.css": ".saas-user-menu",
    "grids/row_sheet.css": ".grid-row-open",
    "forms/tab_states.css": ".form-tabs .nav-link",
    "forms/tab_colors.css": ".form-tabs-list",
    "workspaces/desktop.css": ".st-workspace-home",
    "home/palette.css": ".st-home-dashboard",
}.items():
    assert selector in (PUBLIC / owner).read_text(), f"Check the owner of {selector}"
    for name, text in shared.items():
        assert selector not in text, f"Keep {selector} in {owner}, found in {name}"

for file, unrelated in {
    "workspaces/desktop.css": [".grid-row", ".form-sidebar", ".list-row", ".st-home-dashboard"],
    "forms/palette.css": [".st-hub-", ".st-home-dashboard", ".st-workspace-home"],
    "core/base.js": ["build_workspace_rail()", "show_user_menu()", "get_file_info("],
}.items():
    text = (PUBLIC / file).read_text()
    for token in unrelated:
        assert token not in text, f"Unexpected {token} in {file}"

print("Desk startup, component ownership and shared style boundaries passed.")
