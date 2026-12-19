// Give CSS subgrids enough tracks for the longest column. Frappe still owns
// field visibility. Hidden controls consume no tracks and empty rows collapse.
(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.formFields) return;

	const pending = new Set();
	const selector = ".form-section > .section-body";

	function collectSections(root) {
		if (root.matches?.(selector)) pending.add(root);
		if (root.childElementCount) root.querySelectorAll(selector).forEach(body => pending.add(body));
	}

	// Reuse the Desk observer. Only changed columns and newly mounted sections
	// need attention. Typing, currency changes and window resizing need no reads.
	function collectChanges(mutations) {
		for (const { type, target, addedNodes } of mutations) {
			if (type !== "childList") continue;
			if (target.matches?.(".section-body, .form-column, .form-column > form")) {
				const body = target.closest(selector);
				if (body) pending.add(body);
			}
			for (const node of addedNodes) {
				if (node.nodeType === 1) collectSections(node);
			}
		}
	}

	function alignSections() {
		for (const body of pending) {
			if (!body.isConnected) continue;
			const columns = Array.from(body.children);
			const forms = columns.map(col => col.querySelector(":scope > form"));
			const standard = columns.length > 1 && !body.closest(".form-in-grid") &&
				body.closest(".form-layout") && columns.every((col, i) =>
					col.matches(".form-column") && forms[i] &&
					!col.querySelector(":scope > :not(form, .column-label, .form-column-description), :scope > form ~ form"));
			const rows = standard ? Math.max(...forms.map(form => form.childElementCount)) : 0;
			body.classList.toggle("st-field-rows", rows > 0);
			if (rows) body.style.setProperty("--st-field-rows", String(rows));
			else body.style.removeProperty("--st-field-rows");
		}
		pending.clear();
	}

	theme.formFields = { collectSections, collectChanges, alignSections };
})();
