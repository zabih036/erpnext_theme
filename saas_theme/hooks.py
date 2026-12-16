from hashlib import sha256 as _sha256
from pathlib import Path as _Path

app_name = "saas_theme"
app_title = "theme by hamdard"
app_publisher = "CommitStreet"
app_description = "A modern, polished SaaS UI theme for Frappe Framework "
app_email = "zabih036@mail.com"
app_license = "MIT"
frappe_version = ">=16.0.0 <17.0.0"
categories = ["Customization", "UI/UX"]

# -----------------------------------------------------------------------------
# Desk assets
# -----------------------------------------------------------------------------
# Preserve cascade and controller startup order. See THEME_MAINTENANCE.md.
# Paths are relative to the app's public directory. Use the content itself
# for cache invalidation so editing one feature only invalidates its assets.


def _asset(path):
	content = (_Path(__file__).parent / "public" / path).read_bytes()
	return f"/assets/saas_theme/{path}?v={_sha256(content).hexdigest()[:12]}"


app_include_css = [_asset(path) for path in (
	"core/base.css",
	"inputs/base.css",
	"forms/tab_states.css",
	"forms/sidebar_profile.css",
	"forms/attachments.css",
	"forms/sidebar_details.css",
	"core/surfaces.css",
	"navigation/sidebar_layout.css",
	"navigation/sidebar_menus.css",
	"navigation/collapsed_sidebar.css",
	"navigation/user_menu.css",
	"navigation/rail.css",
	"desk/module_picker.css",
	"desk/widgets.css",
	"forms/connections.css",
	"grids/row_sheet.css",
	"desk/layout.css",
	"forms/surface.css",
	"grids/surface.css",
	"lists/surface.css",
	"workspaces/desktop.css",
	"inputs/controls.css",
	"forms/sections.css",
	"lists/list.css",
	"home/widgets.css",
	"home/layout.css",
	"home/overview.css",
	"home/cards.css",
	"desk/branding.css",
	"desk/identity.css",
	"pages/custom.css",
	"grids/editor_popover.css",
	"inputs/links.css",
	"overlays/link_suggestions.css",
	"forms/palette.css",
	"grids/palette.css",
	"forms/section_colors.css",
	"core/palette.css",
	"home/palette.css",
	"forms/collapsible.css",
	"inputs/form_checks.css",
	"forms/tab_colors.css",
	"forms/collapsible_mobile.css",
	"home/palette_mobile.css",
	"inputs/checks.css",
	"home/charts.css",
	"inputs/checks_mobile.css",
	"navigation/command_palette.css",
	"workspaces/widget_layout.css",
	"navigation/mobile.css",
	"navigation/flow_visibility.css",
	"core/typography.css",
	"workspaces/links.css",
	"navigation/notifications.css",
	"navigation/dock.css",
	"workspaces/navigation.css",
	"workspaces/widgets.css",
	"core/dark.css",
	"workspaces/dark.css",
	"home/dark.css",
	"overlays/dark.css",
	"inputs/dark.css",
	"home/analytics_dark.css",
	"navigation/navbar.css",
	"lists/tree.css",
	"home/spacing.css",
	"core/control_colors.css",
	"inputs/selection.css",
	"grids/column_picker.css",
	"inputs/link_actions.css",
	"lists/tree_checks.css",
	"lists/header.css",
	"core/component_colors.css",
	"inputs/form_link_actions.css",
	"lists/header_hover.css",
	"forms/sidebar.css",
	"workspaces/appearance.css",
	"navigation/drawer.css",
	"forms/sidebar_state.css",
	"grids/currency.css",
	"home/quick_access.css",
	"forms/layout.css",
	"forms/fields.css",
	"grids/rows.css",
	"navigation/actions.css",
	"grids/rows_mobile.css",
	"navigation/actions_mobile.css",
	"grids/selection.css",
	"desk/page_header.css",
	"reports/layout.css",
	"forms/flat.css",
	"reports/responsive.css",
	"forms/flat_mobile.css",
	"reports/datatable.css",
	"grids/editor.css",
	"overlays/stacking.css",
	"grids/editor_sections.css",
	"overlays/popups.css",
	"overlays/priority.css",
	"forms/tabs.css",
	"inputs/modal_links.css",
	"dashboard/widgets.css",
	"workspaces/cards.css",
	"dashboard/cards.css",
	"navigation/sidebar.css",
	"navigation/header.css",
	"inputs/autocomplete.css",
	"navigation/rtl.css",
	"workspaces/rtl.css",
	"dashboard/rtl.css",
	"inputs/rtl_links.css",
)]

app_include_js = [_asset(path) for path in (
	"navigation/rail.js",
	"navigation/user_menu.js",
	"forms/attachments.js",
	"core/base.js",
	"workspaces/desktop.js",
	"lists/list.js",
	"home/overview.js",
	"home/analytics.js",
	"desk/branding.js",
	"desk/identity.js",
	"pages/custom.js",
	"desk/icons_and_charts.js",
	"core/route_loader.js",
	"navigation/mobile.js",
	"navigation/shell.js",
	"navigation/home_button.js",
	"inputs/checks.js",
	"reports/filters.js",
	"core/late_assets.js",
	"navigation/theme_menu.js",
	"forms/sidebar.js",
	"grids/inline_link_loader.js",
	"home/quick_access.js",
	"grids/editor.js",
	"forms/tabs.js",
	"inputs/datepicker.js",
	"forms/journal_entry.js",
	"reports/columns.js",
	"core/interactions.js",
	"overlays/link_suggestions.js",
	"grids/external_link.js",
	"grids/selection.js",
	"workspaces/cards.js",
	"dashboard/cards.js",
	"navigation/sidebar.js",
	"navigation/header_search.js",
)]

# -----------------------------------------------------------------------------
# Login / website assets
# -----------------------------------------------------------------------------

web_include_css = _asset("login/website.css")
web_include_js = [_asset(path) for path in (
	"core/route_loader.js",
	"login/authentication.js",
)]


# Override the initial Frappe /desk <title> and <link rel="icon"> on the
# server, before app_include_js is loaded. The callback itself is path-
# restricted and does not alter public website or login pages.
update_website_context = [
	"saas_theme.branding.update_desk_branding_context",
]
