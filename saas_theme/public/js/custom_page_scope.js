/*
 * Theme-only styling for native scripted Frappe Pages (v16).
 *
 * Classify the current Frappe Page by its route/wrapper, never by title
 * alone, and enhance the existing DOM presentation in place. Custom pages
 * often render asynchronously, and each app uses its own metric-card
 * class names. Semantic labels let us style genuine KPIs and action bands
 * without rewriting page HTML or touching business logic.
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
	const METRICS = new Map(Object.entries({
		"total employees": "neutral",
		"active employees": "success",
		"non-active employees": "neutral",
		"employees with salary due": "warning",
		"present": "success",
		"absent": "warning",
		"on leave": "neutral",
		"half day": "neutral",
		"day off": "neutral",
		"not marked": "warning",
		"expected monthly ctc": "neutral",
		"total salary earned": "neutral",
		"total paid on month's slips": "success",
		"month outstanding": "warning",
		"attendance deductions": "warning",
		"other settlements": "neutral",
		"paid during selected month": "neutral",
		"all months outstanding": "warning",
		"all months credits": "neutral",
		"employees with posted salary": "success",
		"draft slips": "neutral",
		"active employees without slip": "warning",
		"active employees missing salary setup": "warning",
	}));
	const ACTION_LABELS = new Set([
		"employees", "mark attendance", "leaves", "generate salaries",
		"salary slips", "salary payable report", "salary payment history",
	]);
	let pending = false;
	let observed = null;
	let observer = null;

	function eligiblePage() {
		const page = frappe.container?.page;
		const route = frappe.get_route?.() || [];
		const name = route.length === 1 ? String(route[0] || "") : "";
		if (!name || EXCLUDED.has(name.toLowerCase())) return null;
		if (page?.getAttribute?.("data-page-route") !== name) return null;
		const main = page.querySelector?.(".layout-main-section");
		if (!main || page.querySelector(".form-page, .list-view, .report-wrapper")) return null;
		const record = window.locals?.Page?.[name];
		// The router can show the wrapper before locals.Page is populated.
		// Frappe registers a real Page in frappe.pages[name] when created;
		// either registration is sufficient, but a mere boot module isn't.
		const registered = !!(record || frappe.standard_pages?.[name] ||
			frappe.pages?.[name] === page);
		// Page islands own their internal component design.
		if (!registered || record?.island || page.querySelector(".island-page-body")) return null;
		return {page, main};
	}

	function decorate(main) {
		// Only change classes. No node wrapping, moving, cloning, replacing,
		// synthetic events or overriding Page APIs.
		main.querySelectorAll("h1, h2, h3, h4").forEach(heading => {
			const name = (heading.textContent || "").trim();
			if (!name) return;
			if (/human resource.*(?:hr|dashboard)/i.test(name)) {
				heading.classList.add("stcp-dashboard-title");
			} else {
				heading.classList.add("stcp-section-heading");
			}
		});

		// A customer Page can name its KPI cards 'hr-count', 'summary-box',
		// or bare <div>s. Find only a compact block containing ONE exact HR
		// metric label and a displayed numeric value; never style a whole
		// attendance table or a row containing several metrics.
		const elements = main.querySelectorAll("span, small, strong, p, div, label");
		for (const node of elements) {
			if (node.children.length > 1) continue;
			const label = (node.textContent || "").trim().replace(/\s+/g, " ").toLowerCase();
			const tone = METRICS.get(label);
			if (!tone) continue;
			let parent = node.parentElement;
			for (let depth = 0; depth < 4 && parent && parent !== main; depth++, parent = parent.parentElement) {
				const text = (parent.textContent || "").trim();
				if (text.length > 220) break;
				if (!/\d/.test(text)) continue;
				// A label such as "Non-active Employees" contains the shorter
				// "active employees" as a substring. That is ONE KPI, not
				// two: ignore nested prefixes of the exact label.
				const others = Array.from(METRICS.keys()).filter(key =>
					key !== label && !label.includes(key) && text.toLowerCase().includes(key));
				if (others.length) break;
				parent.classList.add("stcp-metric-card");
				parent.setAttribute("data-stcp-tone", tone);
				break;
			}
		}

		// The HR action bar is often hand-written rather than Page actions.
		// Style its EXISTING button container, preserving every listener.
		const buttons = Array.from(main.querySelectorAll("button, a.btn"));
		const actions = buttons.filter(btn => ACTION_LABELS.has(
			(btn.textContent || "").trim().replace(/\s+/g, " ").toLowerCase()));
		if (actions.length >= 3) {
			let parent = actions[0].parentElement;
			for (let depth = 0; depth < 4 && parent && parent !== main; depth++, parent = parent.parentElement) {
				const found = actions.filter(btn => parent.contains(btn));
				if (found.length >= 3) {
					parent.classList.add("stcp-actions");
					break;
				}
			}
		}
		decorateSurfaces(main);
	}

	// Most scripted Pages build their sections in plain divs, not cards.
	// Group the original section wrapper when it contains exactly one
	// section heading plus actual metrics, tables or charts. Do not move
	// content, wrap form fields or treat the entire Page as one panel.
	function decorateSurfaces(main) {
		for (const heading of main.querySelectorAll(".stcp-section-heading")) {
			let parent = heading.parentElement;
			for (let depth = 0; depth < 6 && parent && parent !== main; depth++, parent = parent.parentElement) {
				const headings = parent.querySelectorAll?.(".stcp-section-heading") || [];
				// Never decorate an ancestor that contains multiple HR
				// sections; that would recreate the giant nested sheet.
				if (headings.length > 1) break;
				const content = parent.querySelector?.(
					".stcp-metric-card, table, .datatable, .chart-container, canvas"
				);
				if (headings.length === 1 && content) {
					parent.classList.add("stcp-section-surface");
					break;
				}
			}
		}

		// Prefer one coherent heading-and-actions hero if the Page script
		// already provides a wrapper. Avoid a wrapper containing later KPI
		// sections. If it doesn't exist, heading/actions retain their own
		// card styling without any DOM restructuring.
		const title = main.querySelector?.(".stcp-dashboard-title");
		if (!title) return;
		// A Page script can paint its own pale background on an inner
		// dashboard root, hiding the Page-wide gradient. Mark only the
		// closest existing ancestor containing the HR title and at least
		// two separate metric sections; never mark the Page main itself.
		let ancestor = title.parentElement;
		for (let depth = 0; depth < 8 && ancestor && ancestor !== main;
			depth++, ancestor = ancestor.parentElement) {
			const sections = ancestor.querySelectorAll?.(".stcp-section-heading") || [];
			if (sections.length >= 2 && ancestor.querySelector?.(".stcp-metric-card")) {
				ancestor.classList.add("stcp-dashboard-content");
				break;
			}
		}
		let parent = title.parentElement;
		for (let depth = 0; depth < 5 && parent && parent !== main; depth++, parent = parent.parentElement) {
			if (parent.querySelectorAll?.(".stcp-section-heading")?.length) break;
			if (parent.querySelector?.(".stcp-actions")) {
				parent.classList.add("stcp-hero-surface");
				break;
			}
		}
	}

	function detach() {
		if (observer) observer.disconnect();
		observer = null;
		observed = null;
	}

	function sync() {
		pending = false;
		const result = eligiblePage();
		document.querySelectorAll(".page-container." + CLASS).forEach(node => {
			if (node !== result?.page) node.classList.remove(CLASS);
		});
		if (!result) {
			detach();
			return;
		}
		result.page.classList.add(CLASS);
		decorate(result.main);
		if (observed === result.main || !window.MutationObserver) return;
		detach();
		observed = result.main;
		observer = new MutationObserver(records => {
			// Ignore our own class/attribute styling; only page scripts
			// adding/replacing actual content require re-decoration.
			if (records.some(record => record.type === "childList" &&
				(record.addedNodes.length || record.removedNodes.length))) {
				schedule();
			}
		});
		observer.observe(result.main, { childList: true, subtree: true });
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
