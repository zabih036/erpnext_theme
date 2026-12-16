/* Native Frappe ListView Dashboard — Home-inspired presentation only.
 * Owns #page-dashboard-view .dashboard (real /dashboard-view/Accounts page).
 * Keep NumberCardWidget/ChartWidget routes, data, dates, menus and editor native.
 */
(() => {
	"use strict";
	if (window.__st_dashboard_view_design_v2__) return;
	window.__st_dashboard_view_design_v2__ = true;

	const ROOT = "#page-dashboard-view .dashboard";
	const KPI = ".widget.number-widget-box";
	const featuredIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>';
	const standardIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 10h17"/></svg>';
	const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';
	let timer = null;
	let observer = null;

	const visible = node => !!(node && node.isConnected && node.getClientRects().length &&
		!node.classList.contains("hidden"));

	function currentRoot() {
		// A Desk dashboard can remain mounted while another route is active.
		// Guard by Frappe's real route, independently of the root DOM class.
		const route = (window.frappe && typeof frappe.get_route === "function")
			? frappe.get_route()
			: [];
		if (route && route.length && route[0] !== "dashboard-view") return null;
		return Array.from(document.querySelectorAll(ROOT)).find(visible) || null;
	}

	function decorative(parent, className, html) {
		let element = Array.from(parent.children).find(child => child.classList.contains(className));
		if (!element) {
			element = document.createElement("span");
			element.className = className;
			element.setAttribute("aria-hidden", "true");
			element.innerHTML = html;
			parent.appendChild(element);
		}
		return element;
	}

	function enhanceCard(card, index) {
		card.classList.add("st-dv-kpi-v2");
		card.classList.toggle("st-dv-kpi-featured", index === 0);
		const editing = !!card.querySelector(".drag-handle, .edit-button, .show-or-hide-button");
		card.classList.toggle("st-dv-kpi-editing", editing);
		const head = card.querySelector(".widget-head");
		if (!head) return;
		const icon = decorative(head, "st-dv-kpi-icon", index === 0 ? featuredIcon : standardIcon);
		const variant = index === 0 ? "featured" : "standard";
		if (icon.dataset.variant !== variant) {
			icon.innerHTML = index === 0 ? featuredIcon : standardIcon;
			icon.dataset.variant = variant;
		}
		decorative(card, "st-dv-kpi-open", arrow);
	}

	function enhance() {
		const root = currentRoot();
		if (!root) return;
		Array.from(root.querySelectorAll(KPI)).filter(visible).forEach(enhanceCard);
		root.querySelectorAll(".widget.dashboard-widget-box").forEach(card => {
			card.classList.add("st-dv-chart-v2");
			for (const [selector, message] of [
				[".chart-empty-state", "No data yet"],
				[".chart-loading-state", "Loading…"],
				[".chart-error-state", "Unable to load chart"],
			]) {
				const state = card.querySelector(selector);
				if (!visible(state)) continue;
				// An empty sample SVG can itself contain axis labels.
				const hasMessage = Array.from(state.childNodes).some(node =>
					!node.matches?.(".chart-empty-sample, .st-chart-status") && node.textContent.trim());
				const hint = state.querySelector(".st-chart-status");
				if (hasMessage) hint?.remove();
				else if (!hint) {
					const label = document.createElement("span");
					label.className = "st-chart-status";
					label.textContent = __(message);
					state.appendChild(label);
				}
			}
		});
	}

	function schedule() {
		if (timer !== null) return;
		timer = setTimeout(() => {
			timer = null;
			enhance();
		}, 45);
	}

	function relatesToKPI(mutation) {
		const target = mutation.target;
		const widgets = KPI + ", .widget.dashboard-widget-box";
		if (target && target.nodeType === 1 &&
			(target.matches?.(widgets) || target.closest?.(widgets))) return true;
		return Array.from(mutation.addedNodes || []).some(node =>
			node.nodeType === 1 && (
				node.matches?.(widgets + ", .dashboard-graph, .widget-group") ||
				node.querySelector?.(widgets)
			)
		);
	}

	function start() {
		enhance();
		if (!observer && document.body && typeof MutationObserver === "function") {
			observer = new MutationObserver(records => {
				if (currentRoot() && records.some(relatesToKPI)) schedule();
			});
			observer.observe(document.body, {childList: true, subtree: true});
		}
		if (window.frappe && typeof frappe.after_ajax === "function") {
			frappe.after_ajax(schedule);
		}
	}

	if (typeof $ !== "undefined") {
		$(document).on("page-change.st_dashboard_view_cards_v2", () => {
			schedule();
			setTimeout(enhance, 200);
			setTimeout(enhance, 650);
		});
		$(document).on("list_view_refresh.st_dashboard_view_cards_v2", schedule);
		$(start);
	} else if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", start, {once: true});
	} else {
		start();
	}
})();
