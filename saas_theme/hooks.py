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
# IMPORTANT: This order is intentional and is part of the current working UI.
# Do not reorder, merge, rename, or remove live assets during ordinary feature work.
# See THEME_MAINTENANCE.md for canonical ownership and staged cleanup rules.

app_include_css = [
	"/assets/saas_theme/css/saas_theme.css?v=64",
	"/assets/saas_theme/css/professional_ui.css?v=1",
	"/assets/saas_theme/css/form.css?v=5",
	"/assets/saas_theme/css/list_view.css?v=3",
	"/assets/saas_theme/css/home.css?v=13",
	"/assets/saas_theme/css/brand_shell.css?v=7",
	"/assets/saas_theme/css/desk_identity.css?v=1",
	"/assets/saas_theme/css/custom_page_design.css?v=3",
	"/assets/saas_theme/css/grid_editor_popover.css?v=2",
	"/assets/saas_theme/css/link_control_polish.css?v=2",
	"/assets/saas_theme/css/overlay_link_suggestions.css?v=2",
	"/assets/saas_theme/css/palette.css?v=1",
	"/assets/saas_theme/css/interface.css?v=1",
	"/assets/saas_theme/css/mobile_shell.css?v=2",
	"/assets/saas_theme/css/hide_flow_navigation.css?v=1",
	"/assets/saas_theme/css/workspace_shell_polish.css?v=1",
	"/assets/saas_theme/css/workspace_dashboard.css?v=1",
	"/assets/saas_theme/css/dark.css?v=1",
	"/assets/saas_theme/css/desktop_navbar_refinement.css?v=3",
	"/assets/saas_theme/css/tree_view_refinement.css?v=1",
	"/assets/saas_theme/css/home_clarity_refinement.css?v=1",
	"/assets/saas_theme/css/precision.css?v=1",
	"/assets/saas_theme/css/form_surface.css?v=7",
	"/assets/saas_theme/css/grid_and_action_alignment.css?v=5",
	"/assets/saas_theme/css/grid_row_selection.css?v=1",
	"/assets/saas_theme/css/report_and_form_shell.css?v=5",
	"/assets/saas_theme/css/child_row_editor_finish.css?v=1",
	"/assets/saas_theme/css/overlay_layers.css?v=1",
	"/assets/saas_theme/css/interaction_finish_v2.css?v=2",
	"/assets/saas_theme/css/popup_controls.css?v=1",
	"/assets/saas_theme/css/ui_consolidation_v7.css?v=14",
	"/assets/saas_theme/css/modal_link_actions.css?v=1",
	"/assets/saas_theme/css/native_dashboard_view.css?v=1",
	"/assets/saas_theme/css/workspace_dashboard_design.css?v=4",
	"/assets/saas_theme/css/native_dashboard_view_design.css?v=5",
	"/assets/saas_theme/css/workspace_sidebar_design.css?v=4",
	"/assets/saas_theme/css/desk_header_finish.css?v=4",
	"/assets/saas_theme/css/form_autocomplete_layer.css?v=2",
	"/assets/saas_theme/css/rtl_navbar_alignment.css?v=1",
	"/assets/saas_theme/css/rtl_workspace_kpi.css?v=3",
	"/assets/saas_theme/css/rtl_dashboard_cards.css?v=3",
	"/assets/saas_theme/css/rtl_form_link_actions.css?v=3",
]

app_include_js = [
	"/assets/saas_theme/js/saas_theme.js?v=64",
	"/assets/saas_theme/js/professional_ui.js?v=1",
	"/assets/saas_theme/js/list_view.js?v=5",
	"/assets/saas_theme/js/home_dashboard.js?v=7",
	"/assets/saas_theme/js/home_analytics.js?v=13",
	"/assets/saas_theme/js/brand_shell.js?v=6",
	"/assets/saas_theme/js/desk_identity.js?v=2",
	"/assets/saas_theme/js/custom_page_scope.js?v=3",
	"/assets/saas_theme/js/ui_finish.js?v=1",
	"/assets/saas_theme/js/route_loader.js?v=1",
	"/assets/saas_theme/js/mobile_shell.js?v=3",
	"/assets/saas_theme/js/workspace_shell_polish.js?v=1",
	"/assets/saas_theme/js/final_shell_cleanup.js?v=2",
	"/assets/saas_theme/js/user_theme_menu.js?v=8",
	"/assets/saas_theme/js/form_sidebar_persistence.js?v=2",
	"/assets/saas_theme/js/quick_access_preferences.js?v=4",
	"/assets/saas_theme/js/interaction_finish_v2.js?v=17",
	"/assets/saas_theme/js/overlay_link_suggestions.js?v=6",
	"/assets/saas_theme/js/grid_external_link_popup.js?v=2",
	"/assets/saas_theme/js/grid_row_selection_repair.js?v=1",
	"/assets/saas_theme/js/workspace_dashboard.js?v=2",
	"/assets/saas_theme/js/native_dashboard_view.js?v=4",
	"/assets/saas_theme/js/workspace_sidebar_design.js?v=5",
	"/assets/saas_theme/js/desk_header_search.js?v=1",
]

# -----------------------------------------------------------------------------
# Login / website assets
# -----------------------------------------------------------------------------

web_include_css = "/assets/saas_theme/css/login_refinement.css?v=3"
web_include_js = [
	"/assets/saas_theme/js/route_loader.js?v=2",
	"/assets/saas_theme/js/login_fix.js?v=3",
]


# Override the initial Frappe /desk <title> and <link rel="icon"> on the
# server, before app_include_js is loaded. The callback itself is path-
# restricted and does not alter public website or login pages.
update_website_context = [
	"saas_theme.branding.update_desk_branding_context",
]



from pathlib import Path as _Path
from hashlib import sha256 as _sha256

def _version_assets(assets):
    public_dir = _Path(__file__).resolve().parent / "public"
    prefix = "/assets/saas_theme/"
    result = []

    for asset in assets:
        if not asset.startswith(prefix):
            result.append(asset)
            continue

        clean_url = asset.split("?", 1)[0]
        relative_path = clean_url[len(prefix):]
        file_path = public_dir / relative_path

        if file_path.is_file():
            version = _sha256(
                file_path.read_bytes()
            ).hexdigest()[:12]

            result.append(f"{clean_url}?v={version}")
        else:
            result.append(asset)

    return result


app_include_css = _version_assets(app_include_css)
app_include_js = _version_assets(app_include_js)
