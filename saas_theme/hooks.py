from saas_theme import assets as _assets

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
# Keep script startup order and the movable stylesheets intact.
after_build = "saas_theme.assets.build_stylesheets"
app_include_css = _assets.desk_styles()

app_include_js = [_assets.desk_script(path) for path in (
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
	"forms/fields.js",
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

web_include_css = _assets.asset_url("login/website.css")
web_include_js = [_assets.asset_url(path) for path in (
	"core/route_loader.js",
	"login/authentication.js",
)]


# Override the initial Frappe /desk <title> and <link rel="icon"> on the
# server, before app_include_js is loaded. The callback itself is path-
# restricted and does not alter public website or login pages.
update_website_context = [
	"saas_theme.branding.update_desk_branding_context",
]
