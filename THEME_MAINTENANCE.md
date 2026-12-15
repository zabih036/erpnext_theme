# ERPNext Theme maintenance

Start with the surface the user sees. The Frappe app is `saas_theme` and the
feature directories live in [saas_theme/public](saas_theme/public). A feature's
CSS and JavaScript sit together. Most changes need one of them.

## Where to edit

Paths in the last two columns are relative to the linked directory.

| Surface | Styles | Behavior |
| --- | --- | --- |
| [Home](saas_theme/public/home) | `overview.css` for the main screen, `cards.css` for financial KPIs, `charts.css`, `quick_access.css`, `spacing.css` | `overview.js` for navigation, `analytics.js` for financial data and charts, `quick_access.js` for preferences |
| [Native Workspaces](saas_theme/public/workspaces) | `cards.css` for KPIs, shortcuts and charts, `rtl.css` for mirroring, `widgets.css` for standard widgets | `cards.js` decorates native widgets, `navigation.js` handles the workspace rail, `desktop.js` handles workspace landings |
| [Dashboard View](saas_theme/public/dashboard) | `cards.css` for cards and chart summaries, `widgets.css` for the base layout, `rtl.css` | `cards.js` targets the Dashboard View route |
| [Forms](saas_theme/public/forms) | `layout.css`, `fields.css`, `sections.css`, `palette.css`, `tabs.css`, `flat.css` for forms without tabs, `sidebar.css` and `sidebar_state.css` | `tabs.js` for scroll state, `sidebar.js` for preferences, `journal_entry.js` for debit and credit field visibility |
| [Inputs](saas_theme/public/inputs) | `controls.css` for labels, text, date and select fields, `links.css`, `modal_links.css`, `rtl_links.css`, `autocomplete.css`, `checks.css`, `checkbox_state.css` | `datepicker.js` manages the modal datepicker layer, `checks.js` handles native Check field visibility |
| [Child tables](saas_theme/public/grids) | `rows.css`, `currency.css`, `selection.css`, `child_table.css` for Configure Columns, `editor.css`, `editor_sections.css`, `editor_popover.css` | `editor.js` opens and restores rows and inline menus, `inline_link.js` measures inline options, `external_link.js` handles menus outside expanded editors, `selection.js` and `child_table.js` handle row controls |
| [Reports](saas_theme/public/reports) | `layout.css` for the panel, `filters.css` for the filter grid, `datatable.css` for rows and scrolling, `responsive.css` for breakpoints | `columns.js` fits rendered text, `filters.js` handles classification, labels and native filter geometry |
| [Lists and trees](saas_theme/public/lists) | `list.css` for document lists, `tree.css` for Chart of Accounts and trees | `list.js` controls native list filters |
| [Navigation](saas_theme/public/navigation) | `sidebar.css`, `navbar.css`, `header.css`, `actions.css`, `mobile.css`, `drawer.css`, `rtl.css`, `command_palette.css`, `inline_search.css` | `sidebar.js` handles sidebar search, `header_search.js` scopes visibility, `inline_search.js` and `search_results.js` handle native search, `profile.js`, `theme_menu.js`, `home_button.js` and `mobile.js` handle navigation |
| [Desk identity](saas_theme/public/desk) | `branding.css`, `identity.css`, `page_header.css` | `branding.js` handles company logo, profile and both language entry points, `identity.js` handles the browser tab and selected sidebar, `icons_and_charts.js` handles common visuals |
| [Overlays](saas_theme/public/overlays) | `link_suggestions.css`, `popups.css`, `stacking.css`, `priority.css` | `link_suggestions.js` positions native Link results above cards, dialogs and expanded rows |
| [Custom Pages](saas_theme/public/pages) | `custom.css` for the page surface | `custom.js` marks eligible pages and excludes native views |
| [Login](saas_theme/public/login) | `base.css`, `branding.css`, `website.css` | `authentication.js` preserves the native sign-in flow |
| [Shared foundation](saas_theme/public/core) | `base.css`, `dark.css`, `compatibility.css`, `stability.css`, `search_filters.css` | `base.js`, `route_loader.js`, `late_assets.js`, `interactions.js`, `stability.js` |

Files ending in `_mobile.css` contain narrow-screen rules at their original
cascade positions. Home's `widgets.css` and `layout.css` and Workspaces'
`widget_layout.css` and `appearance.css` supply earlier layout rules.
Use the feature's active card or control styles for routine visual work.

## Examples

- For a wider Stock Ledger header, inspect [reports/columns.js](saas_theme/public/reports/columns.js). For header colors or row typography, edit [reports/datatable.css](saas_theme/public/reports/datatable.css).
- For an RTL Link icon covering text, start in [inputs/rtl_links.css](saas_theme/public/inputs/rtl_links.css). Check the standard form and the expanded child row separately.
- For the Buying workspace KPI, edit [workspaces/cards.css](saas_theme/public/workspaces/cards.css). The Dashboard View and custom Home KPI each have independent card files.
- For a missing Journal Entry amount, check [forms/journal_entry.js](saas_theme/public/forms/journal_entry.js). Preserve permission checks, read-only state, dependencies and user-selected columns.

## Runtime boundaries

[hooks.py](saas_theme/hooks.py) lists the ordered Desk and website assets.
Each hook URL gets its own content hash. Changing a directly registered file
does not require a manual cache bump. Existing DOM IDs, event namespaces,
CSS classes and storage keys may contain numbers for compatibility.

- [core/late_assets.js](saas_theme/public/core/late_assets.js) injects the original stability, profile, child-table, input, search and report assets in order. Checkbox and report functions register before it runs.
- [grids/inline_link_loader.js](saas_theme/public/grids/inline_link_loader.js) preserves inline Link startup after the form sidebar. [navigation/search_results.js](saas_theme/public/navigation/search_results.js) inserts or updates the shared search and filter stylesheet.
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
  playwright@1.56.1 frappe-datatable@1.22.0 sortablejs@1.15.6
NODE_PATH="$deps/node_modules" python3 scripts/check_theme.py --browser
```

The runner discovers `scripts/test_*.py` and `scripts/test_*.js`.
Use `_browser.js` for Chromium tests. For a new asset, register the path
in its hook or loader and the corresponding order check. The audit rejects
unreachable files and unresolved references. The parity test reconstructs
protected migration payloads. Review an intentional behavior change and its
regression test before updating a protected hash.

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
Pashto or Dari RTL. Scroll, reopen the route and hard refresh. Check cold-load
timing because more feature files now load individually. For rollback restore
the previous app revision and rebuild and refresh the same caches.

## Migration history

The [guide through Phase 4F](https://github.com/zabih036/erpnext_theme/blob/1a2bf910633f3aaef2bb9a3ce6081647ed835675/THEME_MAINTENANCE.md)
records earlier migrations and incident investigations. The remaining numbered
stability, inline Link, interaction and overlay files now have feature paths.
Legacy runtime identifiers and the shared compatibility layers remain where
Frappe integrations depend on them.
