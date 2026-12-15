/* Shared Desk lifecycle. Keep feature logic in the modules registered just
 * before this script in hooks.py. Run one scan per animation frame. */
(function () {
	"use strict";
	if (window.__saas_theme_ui_consolidation_v7__) return;
	window.__saas_theme_ui_consolidation_v7__ = true;

	const { gridEditor, formTabs, modalDate, journalEntry, reportColumns } = window.saas_theme;
	const { patchLinkSelector, scanEditors, restoreAllEditors, syncModalLayers,
		isInlineGridInput, scanGridPopups, repositionGridPopups, restoreAllGridPopups } = gridEditor;
	const { bindScrollContainers, syncTabsAtTop } = formTabs;

	const STYLE_ID = "st-ui-consolidation-v7-css";
	const STYLE_HREF = "/assets/saas_theme/overlays/priority.css?v=14";
	let scanRaf = 0;
	let headTimer = 0;
	let bodyObserver = null;
	let headObserver = null;

	function ensureStyleLast() {
		if (!document.head) return;
		let link = document.getElementById(STYLE_ID) ||
			document.querySelector('link[rel="stylesheet"][href*="/assets/saas_theme/overlays/priority.css"]');
		if (link && !link.id) link.id = STYLE_ID;
		if (!link) {
			link = document.createElement("link");
			link.id = STYLE_ID;
			link.rel = "stylesheet";
			link.href = STYLE_HREF;
			document.head.appendChild(link);
			return;
		}
		if (document.head.lastElementChild !== link) document.head.appendChild(link);
	}

	function scheduleStyleLast(delay = 0) {
		clearTimeout(headTimer);
		headTimer = setTimeout(ensureStyleLast, delay);
	}

	function setupStyleOrderGuard() {
		ensureStyleLast();
		if (!document.head || headObserver) return;
		headObserver = new MutationObserver((mutations) => {
			const addedStyle = mutations.some((mutation) =>
				Array.from(mutation.addedNodes || []).some(
					(node) =>
						node.nodeType === 1 &&
						node.id !== STYLE_ID &&
						(node.tagName === "STYLE" || (node.tagName === "LINK" && node.rel === "stylesheet"))
				)
			);
			if (addedStyle) scheduleStyleLast(0);
		});
		headObserver.observe(document.head, { childList: true });
	}

	function scan() {
		scanRaf = 0;
		patchLinkSelector();
		scanEditors();
		journalEntry.refresh();
		reportColumns.fit(window.frappe?.query_report?.datatable);
		scanGridPopups();
		bindScrollContainers(repositionGridPopups);
		syncTabsAtTop();
		syncModalLayers();
		modalDate.sync();
		scheduleStyleLast(0);
	}

	function scheduleScan() {
		if (!scanRaf) scanRaf = requestAnimationFrame(scan);
	}

	function setupBodyObserver() {
		if (!document.body || bodyObserver) return;
		bodyObserver = new MutationObserver((mutations) => {
			const relevant = mutations.some((mutation) => {
				if (mutation.type === "childList") return mutation.addedNodes.length || mutation.removedNodes.length;
				if (mutation.type === "attributes") {
					const target = mutation.target;
					return target?.classList?.contains("grid-row") || target?.classList?.contains("form-tabs-list") || target?.matches?.("ul, [role='listbox'], .modal, .modal-backdrop, .datepicker");
				}
				return false;
			});
			if (relevant) scheduleScan();
		});
		bodyObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
	}

	document.addEventListener("focusin", (event) => {
		if (modalDate.focus(event.target)) scheduleScan();
		if (!isInlineGridInput(event.target)) return;
		scheduleScan();
		setTimeout(scheduleScan, 20);
		setTimeout(scheduleScan, 80);
	}, true);
	document.addEventListener("input", (event) => {
		if (!isInlineGridInput(event.target)) return;
		scheduleScan();
		setTimeout(scheduleScan, 30);
	}, true);
	document.addEventListener("awesomplete-open", scheduleScan, true);
	document.addEventListener("awesomplete-close", () => setTimeout(scheduleScan, 0), true);
	window.addEventListener("resize", () => { repositionGridPopups(); syncTabsAtTop(); }, { passive: true });
	window.addEventListener("scroll", repositionGridPopups, { passive: true, capture: true });

	if (window.jQuery) {
		journalEntry.bind(scheduleScan);
		window.jQuery(document).off("page-change.saasUiV7").on("page-change.saasUiV7", () => {
			restoreAllGridPopups();
			restoreAllEditors();
			modalDate.reset();
			setTimeout(scheduleScan, 0);
			setTimeout(scheduleScan, 120);
		});
	}

	function init() {
		document.getElementById("saas-theme-inline-grid-popup-v5-css")?.remove();
		setupStyleOrderGuard();
		setupBodyObserver();
		scan();
		setTimeout(scan, 120);
		setTimeout(scan, 500);
	}
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
	else init();
})();
