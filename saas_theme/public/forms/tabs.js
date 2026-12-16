(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.formTabs) return;

	/* Frappe listens to .main-section but reads document scrollTop. Reset stale
	   sticky classes using the actual scroll container when the user returns top. */
	function actualScrollTop() {
		const mainTop = Array.from(document.querySelectorAll(".main-section")).reduce((max, node) => Math.max(max, Number(node.scrollTop || 0)), 0);
		return Math.max(mainTop, Number(document.scrollingElement?.scrollTop || 0), Number(window.scrollY || 0));
	}

	function mainFormTabs() {
		return Array.from(document.querySelectorAll(".form-page > .form-tabs-list, .form-layout .form-tabs-list")).filter((tabs) => !tabs.closest(".form-in-grid"));
	}

	function syncTabsAtTop() {
		const atTop = actualScrollTop() <= 2;
		mainFormTabs().forEach((tabs) => {
			if (atTop) {
				tabs.classList.remove("form-tabs-sticky-up", "form-tabs-sticky-down", "show-navbar");
				tabs.classList.add("st-v7-tabs-at-top");
				tabs.style.removeProperty("top");
			} else tabs.classList.remove("st-v7-tabs-at-top");
		});
	}

	// Move just the strip. scrollIntoView would also jump the Desk page.
	function revealTab(tab) {
		const strip = tab?.closest?.(".form-tabs-list");
		if (!strip || strip.scrollWidth <= strip.clientWidth) return;
		const bounds = strip.getBoundingClientRect();
		const link = tab.getBoundingClientRect();
		const delta = link.left < bounds.left ? link.left - bounds.left :
			Math.max(0, link.right - bounds.right);
		if (delta) strip.scrollLeft += delta;
	}

	document.addEventListener("focusin", event => revealTab(event.target.closest?.(".nav-link")));
	window.jQuery?.(document).on("shown.bs.tab.saasFormTabs", ".form-tabs-list .nav-link",
		event => revealTab(event.target));

	function bindScrollContainers(onScroll) {
		document.querySelectorAll(".main-section").forEach((main) => {
			if (main.dataset.stV7ScrollBound === "1") return;
			main.dataset.stV7ScrollBound = "1";
			main.addEventListener("scroll", () => {
				syncTabsAtTop();
				onScroll();
				if (actualScrollTop() <= 2) setTimeout(syncTabsAtTop, 540);
			}, { passive: true });
		});
	}

	theme.formTabs = { bindScrollContainers, syncTabsAtTop };
})();
