/*
 * SaaS Theme — native Frappe Page (custom/scripted Page) styling scope.
 *
 * Frappe v16 Page scripts are registered in locals.Page or
 * frappe.standard_pages and rendered in frappe.pages[route].
 * Unlike Form/List/Report/Workspace, those pages frequently provide their
 * own KPI, form-filter, action and table markup. Mark only an actual Page
 * route so our generic modern surfaces never alter transactional views.
 *
 * No DOM reparenting, injected controls, API overrides or Page script edits.
 */
(() => {
	"use strict";
	if (window.__stCustomPageScope) return;
	window.__stCustomPageScope = true;

	const CLASS = "st-themed-custom-page";
	const EXCLUDED = new Set([
		"workspaces", "workspace", "home", "desktop", "dashboard",
		"query-report", "report", "form", "list", "tree", "calendar",
		"kanban", "gantt", "image", "print", "printview", "login",
		"flow", "user-settings", "permission-manager", "website",
	]);
	let pending = false;

	function sync() {
		pending = false;
		const page = frappe.container?.page;
		const route = frappe.get_route?.() || [];
		// More than one segment belongs to a resource/list/report route, or
		// a Page island with nested routing that owns its own layout.
		const name = route.length === 1 ? String(route[0] || "") : "";
		const normalized = name.toLowerCase();
		const registered = !!(
			(window.locals?.Page && window.locals.Page[name]) ||
			frappe.standard_pages?.[name]
		);
		const eligible = !!(
			name && !EXCLUDED.has(normalized) && registered &&
			page?.getAttribute?.("data-page-route") === name &&
			page.querySelector?.(".layout-main-section") &&
			!page.querySelector(".form-page, .list-view, .report-wrapper, .datatable")
		);
		// Remove a class from the previous Page only when we own it; the
		// native Page remains mounted and untouched for route return.
		document.querySelectorAll(".page-container." + CLASS).forEach(node => {
			if (node !== page || !eligible) node.classList.remove(CLASS);
		});
		if (eligible) page.classList.add(CLASS);
	}

	function schedule() {
		if (pending) return;
		pending = true;
		requestAnimationFrame(sync);
	}

	if (typeof window.$ === "function") {
		$(document).on("page-change.st_custom_page_scope", schedule);
		$(document).ready(schedule);
	} else {
		document.addEventListener("DOMContentLoaded", schedule, { once: true });
	}
	if (document.readyState !== "loading") schedule();

	window.saas_theme = window.saas_theme || {};
	window.saas_theme.custom_page_scope = { sync };
})();
