# ERPNext Theme maintenance

Start with the surface the user sees. The Frappe app is `saas_theme` and the
feature directories live in [saas_theme/public](saas_theme/public). A feature's
CSS and JavaScript sit together. Most changes need one of them.

## Where to edit

Paths in the last two columns are relative to the linked directory.

| Surface | Styles | Behavior |
| --- | --- | --- |
| [Home](saas_theme/public/home) | `overview.css` for the main screen, `cards.css` for financial KPIs, `charts.css`, `quick_access.css`, `spacing.css` | `overview.js` for navigation, `analytics.js` for financial data and charts, `quick_access.js` for preferences |
| [Native Workspaces](saas_theme/public/workspaces) | `cards.css` for KPIs, shortcuts and charts, `rtl.css` for mirroring, `widgets.css` for standard widgets, `links.css` and `links_mobile.css` for shortcuts, `navigation.css` for reduced motion and dark surfaces | `cards.js` decorates native widgets, `desktop.js` handles workspace landings |
| [Dashboard View](saas_theme/public/dashboard) | `cards.css` for cards and chart summaries, `widgets.css` for the base layout, `rtl.css` | `cards.js` targets the Dashboard View route |
| [Forms](saas_theme/public/forms) | `layout.css`, `fields.css`, `sections.css`, `palette.css`, `tabs.css`, `flat.css` for forms without tabs, `sidebar.css` and `sidebar_state.css`, `connections.css`, `attachments.css` | `fields.js` for column row counts, `attachments.js` for file badges and rows, `tabs.js` for scroll state, `sidebar.js` for preferences, `journal_entry.js` for debit and credit field visibility |
| [Inputs](saas_theme/public/inputs) | `base.css` for focus and control geometry, `controls.css` for labels, text, date and select fields, `links.css`, `modal_links.css`, `rtl_links.css`, `autocomplete.css`, `checks.css`, `checkbox_state.css` | `datepicker.js` manages the modal datepicker layer, `checks.js` handles native Check field visibility |
| [Child tables](saas_theme/public/grids) | `row_sheet.css` for the initial editor surface, `rows.css`, `column_picker.css`, `currency.css`, `selection.css`, `child_table.css` for Configure Columns, `editor.css`, `editor_sections.css`, `editor_popover.css` | `editor.js` opens and restores rows and inline menus, `inline_link.js` supports older editors, `external_link.js` handles menus outside expanded editors, `selection.js` and `child_table.js` handle row controls |
| [Reports](saas_theme/public/reports) | `layout.css` for the panel, `filters.css` for the filter grid, `datatable.css` for rows and scrolling, `responsive.css` for breakpoints | `columns.js` fits rendered text, `filters.js` handles classification, labels and native filter geometry |
| [Lists and trees](saas_theme/public/lists) | `surface.css` and `list.css` for document lists, `header.css` and `header_hover.css` for headings, `tree.css` for Chart of Accounts and trees | `list.js` controls native list filters |
| [Workspace rail and user menu](saas_theme/public/navigation) | `rail.css`, `user_menu.css`, `sidebar_layout.css`, `sidebar_menus.css`, `collapsed_sidebar.css` | `rail.js` handles workspace selection and rail state, `user_menu.js` extends the same sidebar object |
| [Notifications and dock](saas_theme/public/navigation) | `notifications.css`, `notifications_mobile.css`, `dock.css` | `shell.js` positions the notification panel and disables the native dock |
| [Navigation](saas_theme/public/navigation) | `sidebar.css`, `navbar.css`, `header.css`, `actions.css`, `mobile.css`, `drawer.css`, `rtl.css`, `command_palette.css`, `inline_search.css` | `sidebar.js` handles sidebar search, `header_search.js` scopes visibility, `inline_search.js` and `search_results.js` handle native search, `profile.js`, `theme_menu.js`, `home_button.js` and `mobile.js` handle navigation |
| [Desk identity](saas_theme/public/desk) | `branding.css`, `identity.css`, `page_header.css`, `layout.css`, `widgets.css`, `module_picker.css` | `branding.js` handles company logo, profile and both language entry points, `identity.js` handles the browser tab and selected sidebar, `icons_and_charts.js` handles common visuals |
| [Overlays](saas_theme/public/overlays) | `link_suggestions.css`, `popups.css`, `stacking.css`, `priority.css` | `link_suggestions.js` positions native Link results above cards, dialogs and expanded rows |
| [Custom Pages](saas_theme/public/pages) | `custom.css` for the page surface | `custom.js` marks eligible pages and excludes native views |
| [Login](saas_theme/public/login) | `base.css`, `branding.css`, `website.css` | `authentication.js` preserves the native sign-in flow |
| [Shared foundation](saas_theme/public/core) | `base.css` for tokens and buttons, `typography.css`, `surfaces.css`, `palette.css`, `control_colors.css`, `component_colors.css`, `dark.css` | `base.js` registers startup events, `route_loader.js`, `late_assets.js`, `interactions.js`, `stability.js` |

Files ending in `_mobile.css` contain narrow-screen rules at their original
cascade positions. Home's `widgets.css` and `layout.css` and Workspaces'
`widget_layout.css` and `appearance.css` supply earlier layout rules.
Use the feature's active card or control styles for routine visual work.

## Examples

- For section arrows after a currency change, see [forms/collapsible.css](saas_theme/public/forms/collapsible.css). Frappe replaces the contents of the heading when it updates the label. The fallback follows the native collapsed class and yields to the native indicator.
- For alignment in any DocType or Quick Entry dialog, edit [forms/fields.css](saas_theme/public/forms/fields.css). [forms/fields.js](saas_theme/public/forms/fields.js) counts fields in the longest column using the shared Desk observer. CSS pairs label and value rows when supported. Avoid route and field-name filters. Keep expanded child row layout in `grids/` and preserve hidden controls.
- For Stock Entry movement columns, BOM Exploded Items, or keyboard access to
  the row pencil, start in [grids/rows.css](saas_theme/public/grids/rows.css)
  and [grids/selection.js](saas_theme/public/grids/selection.js). Compact
  widths do not alter field order, visibility, or saved GridView settings.
  Pinned columns and the Full Widths option retain native sizing.
- For a wider Stock Ledger header, inspect [reports/columns.js](saas_theme/public/reports/columns.js). For header colors or row typography, edit [reports/datatable.css](saas_theme/public/reports/datatable.css).
- For an RTL Link icon covering text, start in [inputs/rtl_links.css](saas_theme/public/inputs/rtl_links.css). Check the standard form and the expanded child row separately.
- For the Buying workspace KPI, edit [workspaces/cards.css](saas_theme/public/workspaces/cards.css). The Dashboard View and custom Home KPI each have independent card files.
- For a missing Journal Entry amount, check [forms/journal_entry.js](saas_theme/public/forms/journal_entry.js). Preserve permission checks, read-only state, dependencies and user-selected columns.

## How Desk loads styles

[assets.py](saas_theme/assets.py) lists the editable CSS files in cascade order.
Use the feature map above for an edit. A change within a file needs no manifest
edit. For a new stylesheet, add its path once to `STYLE_GROUPS` and update the
[order check](scripts/validate_theme_architecture.py). Use root-relative asset
URLs or data URLs. Directory-relative URLs would resolve under the build directory.

The Frappe `after_build` hook joins adjacent sources without rewriting selectors,
media conditions or RTL rules. The 113 source files produce 13 generated files
plus two direct links for overlays and form tabs. The groups preserve the existing
order across features. Each output has its own content hash. Generated files
under `saas_theme/public/dist/theme/` are ignored by Git.

On hook load, missing or stale groups fall back to their individual source URLs.
Run `bench build --app saas_theme` and follow the cache and restart steps in
the [update procedure](README.md#updating) to serve the grouped files.
Use `python3 scripts/theme_assets.py --verify-build` to check a completed build.

### Styles loaded after Desk startup

For styles that used to share a file, start with the feature below. Paths are
relative to [saas_theme/public](saas_theme/public).

| Change | Files |
| --- | --- |
| Page title, header actions and profile | `navigation/page_actions.css`, `header_utilities.css`, `header_typography.css`, `sidebar_typography.css` |
| Form cards, labels, comments and activity | `forms/section_cards.css`, `typography.css`, `activity.css` |
| Native checkboxes and grid cells | `inputs/check_controls.css`, `grids/cell_surface.css` |
| Report filters and results | `reports/filter_layout.css`, `filter_checks.css`, `result_surface.css`, `table_surface.css` |
| Inline header search results | `navigation/search_results.css`, `search_results_dark.css`, `search_results_mobile.css` |
| Open autocomplete menus | `overlays/autocomplete.css` |
| Query Report column filters | `reports/column_filters.css`, `column_filters_dark.css` |
| Shared colors and font family | `core/surface_tokens.css`, `typography_tokens.css` |

[core/stability.css](saas_theme/public/core/stability.css) and
[core/search_filters.css](saas_theme/public/core/search_filters.css) are ordered
import lists. Each import belongs at its original cascade position. Some
responsive files inherit their width condition from the import. Check that
condition before editing tablet and phone rules.

[late_styles.py](saas_theme/late_styles.py) assembles these lists into two
stylesheets during the normal Bench build. It writes copies of the two loaders
with content hashes in the generated URLs. Source loaders remain usable if
any output is stale or missing. Browsers then follow the individual imports,
so run the deployment check to catch incomplete builds.

For a late style change, edit its feature file and increment the corresponding
import version for unbuilt checkouts. Keep feature paths out of `STYLE_GROUPS`
when they are already imported here. The [parity check](scripts/validate_asset_parity.py)
reconstructs both original sheets, including their media conditions.

## Runtime boundaries

[hooks.py](saas_theme/hooks.py) registers the Desk styles, scripts and website
assets. The rail, user menu and attachments register before [core/base.js](saas_theme/public/core/base.js)
binds Desk events. Keep that startup sequence. Direct script and website hook
URLs use content hashes. Existing DOM IDs, event namespaces, CSS classes and
storage keys may contain numbers for compatibility.

- [desk/branding.js](saas_theme/public/desk/branding.js) shares one company lookup per page with [desk/identity.js](saas_theme/public/desk/identity.js). The tab still validates its favicon URL and can start without the header script. Keep company data out of persistent browser storage.
- [core/late_assets.js](saas_theme/public/core/late_assets.js) injects the original stability, profile, child-table, input, search and report assets in order. Checkbox and report functions register before it runs.
- [grids/inline_link_loader.js](saas_theme/public/grids/inline_link_loader.js) preserves inline Link startup after the form sidebar. [grids/editor.js](saas_theme/public/grids/editor.js) owns current inline popup geometry and keeps an expanded child row visible in its own dialog. The loader waits for the editor to register. It requests the legacy stylesheet and script only when the editor lacks `ownsInlinePopupGeometry`. [navigation/search_results.js](saas_theme/public/navigation/search_results.js) inserts or updates the shared search and filter stylesheet.
- [navigation/home_button.js](saas_theme/public/navigation/home_button.js) routes both Home controls through Frappe. [home/overview.js](saas_theme/public/home/overview.js) retains the connected custom dashboard for the same Desk user. Frappe v16 normally empties the desktop on every page show. Only that show callback is skipped on a valid return. Keep explicit updates, Desktop Icons and the workspace fallback native. Analytics and Quick Access recheck data and access on each visit. [core/route_loader.js](saas_theme/public/core/route_loader.js) skips progress on a retained Home.
- [forms/journal_entry.js](saas_theme/public/forms/journal_entry.js) checks the active document again after save, native field refresh and row creation. A new draft may ask Frappe to rebuild a missing selected column once, before editing. Preserve native visibility, field access, custom grid choices and posted values.
- [core/interactions.js](saas_theme/public/core/interactions.js) coordinates one animation-frame scan, route cleanup and event bindings. Register feature logic before this controller. It moves the existing overlay and form-tab links together to the end of the head.
- Dynamic URLs and the two links in [login.html](saas_theme/www/login.html) retain explicit cache versions. If their contents change, update the corresponding loader URL and its regression expectation. Preserve injection IDs and script timing.
- Keep browser popovers inside their native grid rows where supported. Frappe owns input focus, validation, permissions, selected columns, DataTable widths, manual column resizing and virtual row heights.

Server code stays in the app package. [home.py](saas_theme/home.py) enforces
sidebar visibility and permissions. Revenue uses the selected company's
submitted Income GL postings, net credit less debit, excluding cancelled
entries and Period Closing Vouchers. [language.py](saas_theme/language.py)
updates the signed-in user's enabled language. [branding.py](saas_theme/branding.py)
sets the initial Desk identity. The [login controller](saas_theme/www/login.py)
supplies company branding for the website.

## Checks

From the repository root, run the architecture, dependency, syntax and feature checks with Python and Node.js.

```bash
python3 scripts/check_theme.py
```

For the same full suite used by [GitHub Actions](.github/workflows/theme-architecture-check.yml),
install the test dependencies in a temporary directory. A local Chrome or Chromium
executable is required. Set `CHROME_BIN` if it is outside the search path.

```bash
deps=$(mktemp -d)
npm install --prefix "$deps" --no-package-lock --ignore-scripts \
  playwright@1.56.1 jquery@3.7.1 frappe-datatable@1.22.0 sortablejs@1.15.6
NODE_PATH="$deps/node_modules" python3 scripts/check_theme.py --browser
```

The runner discovers `scripts/test_*.py` and `scripts/test_*.js`.
Use `_browser.js` for Chromium tests. The browser suite builds the ignored
stylesheets, compares the rules Chromium parses from both delivery modes and
exercises the built links. For a new script, register the path in its hook or
loader and the corresponding order check. The audit rejects
unreachable files and unresolved references. The parity test reconstructs
protected migration payloads. Review an intentional behavior change and its
regression test before updating a protected hash.

### Desk startup measurements

The [startup test](scripts/test_desk_performance_browser.js) serves the built
theme and jQuery over local HTTP with gzip. It uses a small Item form and
a simulated Frappe API. Each pair starts with a fresh Chromium context,
then opens a second page with the same HTTP cache. Service workers are off.
The desktop profile uses 1440 × 900, 20 ms latency and 20 Mbps downloads.
The Pixel 7 profile uses 4× CPU slowdown, 120 ms latency and 4 Mbps downloads.

The full browser suite runs three pairs per profile. After the build above,
repeat the startup test independently with the same dependencies.

```bash
CHROME_BIN="$(command -v google-chrome || command -v chromium)" \
  NODE_PATH="$deps/node_modules" DESK_RUNS=5 node scripts/test_desk_performance_browser.js
```

Read the median and range in the `Desk fixture` log lines. Readiness means
the first frame after DOMContentLoaded with a visible aligned field. The
test samples the whole page's script and long-task times 750 ms after load.
Theme JS resource counts include cache hits. Transfer sizes come from
Resource Timing and include estimated headers. Only request and functional
checks can fail the build. Timing varies with the runner.

On the current build, expect 37 direct scripts, five injected scripts, one
company lookup and no legacy inline Link files. On a repeat visit the
fixture should transfer zero theme script bytes. Actual site caching,
Frappe boot, server latency, permissions and record rendering require
separate measurements on staging.

## Staging and rollout

Use the [README update procedure](README.md#updating) after review. The
public paths changed. Refresh cached Desk HTML and website caches along with
the assets so older pages do not request removed URLs. Check any custom app
or reverse proxy that hardcodes the previous paths. Verify the local asset
tree and optionally compare representative HTTP responses from the Bench root.

```bash
bash apps/saas_theme/scripts/check_theme_deployment.sh "$PWD" https://YOUR_SITE
```

On a staging site check Home, native Workspace and Dashboard, Purchase Invoice
Item selection, Journal Entry amounts, Stock Ledger scrolling, sidebar search
and login. Exercise light and dark, desktop and phone widths, English LTR and
Pashto or Dari RTL. Use the pencil to edit a child row, select a Link result,
then scroll and reopen the editor. Save a test Journal Entry and use New twice without a reload.
Verify both amount controls inline and in the row editor after choosing an
account. Submit a test Journal Entry and verify both read-only amounts before
refreshing. Return Home with the page button and sidebar, then go Back.
Check that Desk keeps the same browser document, navbar, dashboard and card
elements across visits. Confirm fresh data and Quick Access permissions.
On a phone check the header, list actions
and form toolbar. Check the 15 initial theme stylesheet links separately from
the late styles and measure cold-load timing on the site. For rollback restore
the previous app revision and rebuild and refresh the same caches.

## Migration history

The [guide through Phase 4F](https://github.com/zabih036/erpnext_theme/blob/1a2bf910633f3aaef2bb9a3ce6081647ed835675/THEME_MAINTENANCE.md)
records earlier migrations and incident investigations. The remaining numbered
stability, inline Link, interaction and overlay files now have feature paths.

The next cleanup separated the shared Desk foundation, component colors, form
attachments, rail and menu into the feature files above. The previous
`workspaces/navigation.js` controller now lives in `navigation/shell.js`.

The shared form alignment work removed the Purchase Invoice stylesheet and
moved layout rules to `forms/fields.css` and `forms/fields.js`. The late CSS
cleanup moved both mixed stylesheets into 28 feature sources while keeping
their two load positions.

### Remaining work

1. Verify the built files on staging with the rollout checks above. Record the cold and warm Desk load times on desktop and mobile.
2. Review JavaScript loading with those measurements. Compare actual requests, transferred bytes and execution time with the previous revision using the same browser, test user, route and data. Verify the tab title, company logo and first inline Link selection on each device.
3. If measurements justify grouping scripts, preserve registration order, failure isolation and the current sidebar, search, child editor and form lifecycles. Run the full browser suite and repeat the staging measurements.
