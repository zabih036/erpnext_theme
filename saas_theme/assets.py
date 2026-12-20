"""Ordered Desk CSS sources and the optional Bench build output."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from saas_theme import late_styles

PUBLIC = Path(__file__).parent / "public"

# Group only contiguous sources. Their order, including mobile and RTL rules,
# is part of the cascade. The two movable links must stay separate.
STYLE_GROUPS = {
	"foundation": (
		"core/base.css",
		"inputs/base.css",
		"forms/tab_states.css",
		"forms/sidebar_profile.css",
		"forms/attachments.css",
		"forms/sidebar_details.css",
		"core/surfaces.css",
	),
	"navigation": (
		"navigation/sidebar_layout.css",
		"navigation/sidebar_menus.css",
		"navigation/collapsed_sidebar.css",
		"navigation/user_menu.css",
		"navigation/rail.css",
	),
	"surfaces": (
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
	),
	"home": (
		"home/widgets.css",
		"home/layout.css",
		"home/overview.css",
		"home/cards.css",
	),
	"controls": (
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
	),
	"shell": (
		"navigation/command_palette.css",
		"workspaces/widget_layout.css",
		"navigation/mobile.css",
		"navigation/flow_visibility.css",
		"core/typography.css",
		"workspaces/links.css",
		"navigation/notifications.css",
		"navigation/dock.css",
		"workspaces/links_mobile.css",
		"navigation/notifications_mobile.css",
		"workspaces/navigation.css",
		"workspaces/widgets.css",
	),
	"dark": (
		"core/dark.css",
		"workspaces/dark.css",
		"home/dark.css",
		"overlays/dark.css",
		"inputs/dark.css",
		"home/analytics_dark.css",
	),
	"selection": (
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
	),
	"forms": (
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
	),
	"reports": (
		"reports/layout.css",
		"forms/flat.css",
		"reports/responsive.css",
		"forms/flat_mobile.css",
		"reports/datatable.css",
	),
	"editors": (
		"grids/editor.css",
		"overlays/stacking.css",
		"grids/editor_sections.css",
		"overlays/popups.css",
	),
	"priority": (
		"overlays/priority.css",
	),
	"tabs": (
		"forms/tabs.css",
	),
	"widgets": (
		"inputs/modal_links.css",
		"dashboard/widgets.css",
		"workspaces/cards.css",
		"dashboard/cards.css",
	),
	"header": (
		"navigation/sidebar.css",
		"navigation/header.css",
		"inputs/autocomplete.css",
		"navigation/rtl.css",
		"workspaces/rtl.css",
		"dashboard/rtl.css",
		"inputs/rtl_links.css",
	),
}


def asset_url(path, content=None):
	if content is None:
		content = (PUBLIC / path).read_bytes()
	return f"/assets/saas_theme/{path}?v={sha256(content).hexdigest()[:12]}"


def group_path(name):
	return f"dist/theme/{name}.css"


def group_content(paths):
	return b"\n".join((PUBLIC / path).read_bytes() for path in paths)


def desk_styles():
	"""Use original source links for any group that has not been built or is stale."""
	urls = []
	for name, paths in STYLE_GROUPS.items():
		if len(paths) > 1:
			path = group_path(name)
			try:
				content = (PUBLIC / path).read_bytes()
			except FileNotFoundError:
				content = None
			if content is not None and content == group_content(paths):
				urls.append(asset_url(path, content))
				continue
		urls.extend(asset_url(path) for path in paths)
	return urls


def desk_script(path):
	"""Fall back to the original loader if any of its generated dependencies is stale."""
	if path != late_styles.LOADER:
		return asset_url(path)
	built = late_styles.OUTPUTS[path]
	if (PUBLIC / built).is_file():
		try:
			files = late_styles.outputs(PUBLIC, asset_url)
			if all((PUBLIC / name).read_bytes() == data for name, data in files.items()):
				return asset_url(built, files[built])
		except FileNotFoundError:
			# A concurrent Bench rebuild can temporarily remove dist.
			pass
	return asset_url(path)


def _write_changed(output, content):
	if output.is_file() and output.read_bytes() == content:
		return
	output.parent.mkdir(parents=True, exist_ok=True)
	with TemporaryDirectory(dir=output.parent) as directory:
		path = Path(directory) / output.name
		path.write_bytes(content)
		path.chmod(0o644)
		path.replace(output)


def write_stylesheets(served=None):
	"""Publish complete files atomically, including on benches that copy assets."""
	roots = {PUBLIC.resolve()}
	if served is not None:
		roots.add(served.resolve())
	for name, paths in STYLE_GROUPS.items():
		if len(paths) > 1:
			content = group_content(paths)
			for root in roots:
				_write_changed(root / group_path(name), content)
	for path, content in late_styles.outputs(PUBLIC, asset_url).items():
		for root in roots:
			_write_changed(root / path, content)


def build_stylesheets():
	"""Frappe after_build entry point. Hook discovery itself is read-only."""
	import frappe

	write_stylesheets(Path(frappe.local.sites_path) / "assets" / "saas_theme")
