# Working on ERPNext Theme

Read [THEME_MAINTENANCE.md](THEME_MAINTENANCE.md) and inspect the relevant
hook, late loader and feature tests before editing. The app package is
`saas_theme`. CSS and JavaScript live together under `saas_theme/public/<feature>/`.

- Start in the directory for the requested screen or control. Keep unrelated features unchanged. Use the existing owner file instead of adding another numbered or temporary override.
- Register initial Desk CSS in `saas_theme/assets.py`, late CSS in the existing `core/stability.css` or `core/search_filters.css` import list, and scripts in `saas_theme/hooks.py` or the existing late loader. Update the order check. Leave generated `public/dist/` files out of commits.
- Keep custom Home, native Workspaces and Dashboard View independent. Check shared styles and event handlers when a change affects more than one surface.
- Preserve Frappe permissions, native field and grid behavior, route cleanup, load order, translated labels and RTL layouts.
- Run `python3 scripts/check_theme.py` and use `--browser` for Chromium checks. Include focused regression coverage for changes. Report any checks requiring a live site.
- Check for an existing pull request for the change and update it when available. Keep deployment separate from code review.
