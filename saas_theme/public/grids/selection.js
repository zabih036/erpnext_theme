/*
 * Frappe v16 Grid row-select visibility repair.
 *
 * Not a replacement selector or delete controller: the native delegated
 * Grid.setup_check() handler owns .grid-row-check, doc.__checked and the
 * Delete row / Delete N rows actions. We repair only missing checkbox
 * markup after a grid re-render, and never add selection to read-only
 * or denied grids. Presentation helpers for the native row action and
 * Stock Entry/BOM grid widths also reuse this observer.
 */
(() => {
	"use strict";
	if (typeof frappe === "undefined" || window.__st_grid_row_selection_repair) return;
	window.__st_grid_row_selection_repair = true;

	const ELIGIBLE_FIELD = '.frappe-control[data-fieldtype="Table"], .frappe-control[data-fieldtype="Table MultiSelect"]';
	let observer = null;
	let pending = null;

	function eligibleGrid(element) {
		const control = element.closest(ELIGIBLE_FIELD);
		const fieldname = control?.getAttribute("data-fieldname");
		const frm = window.cur_frm;
		if (!control || !fieldname || !frm?.fields_dict) return null;
		const grid = frm.fields_dict[fieldname]?.grid;
		if (!grid || typeof grid.is_editable !== "function" || !grid.is_editable()) return null;
		if (grid.df?.cannot_delete_rows || grid.display_status !== "Write") return null;
		if (!grid.wrapper?.[0]?.contains(element)) return null;
		if (!grid.grid_rows_by_docname || !grid.remove_rows_button?.length) return null;
		return grid;
	}

	function ensureCheckbox(container, grid, row, label) {
		if (!container || container.querySelector("input.grid-row-check")) return false;
		// Never change a filter/search row, header placeholder, or a native
		// custom checkbox. Only fill a genuinely missing native selector.
		if (container.classList.contains("search") || container.querySelector('input[type="checkbox"]')) return false;
		const input = document.createElement("input");
		input.type = "checkbox";
		input.className = "grid-row-check st-repaired-grid-row-check";
		input.tabIndex = -1;
		if (row) {
			const docname = row.getAttribute("data-name");
			const nativeRow = grid.grid_rows_by_docname[docname];
			if (!docname || !nativeRow?.doc) return false;
			input.checked = !!nativeRow.doc.__checked;
			const number = row.getAttribute("data-idx") || nativeRow.doc.idx;
			input.setAttribute("aria-label", __("Select row {0}", [number]));
		} else {
			input.setAttribute("aria-label", __("Select all rows"));
		}
		// The wrapper already delegates input.grid-row-check clicks to
		// Grid.setup_check(); no additional click/selection/deletion handler.
		container.appendChild(input);
		return true;
	}

	function enhanceGrid(formGrid) {
		const grid = eligibleGrid(formGrid);
		if (!grid) {
			formGrid.classList.remove("st-grid-row-selection-ready");
			return;
		}

		formGrid.classList.add("st-grid-row-selection-ready");
		const heading = formGrid.querySelector(".grid-heading-row .row-check:not(.search)");
		if (heading) ensureCheckbox(heading, grid, null, "all");

		formGrid.querySelectorAll(".grid-body .grid-row[data-name]").forEach(row => {
			const nativeRow = grid.grid_rows_by_docname[row.dataset.name];
			if (!nativeRow?.doc) return;
			let cell = row.querySelector(".data-row > .row-check:not(.search)");
			if (!cell) cell = row.querySelector(".row-check:not(.search)");
			if (!cell) {
				const group = row.querySelector(".data-row");
				const index = group?.querySelector(".row-index");
				if (!group || !index) return; // Frappe's template-only row
				cell = document.createElement("div");
				cell.className = "row-check sortable-handle col";
				group.insertBefore(cell, index);
			}
			ensureCheckbox(cell, grid, row);
		});
	}

	const ROW_ACTION = ".grid-body .grid-row[data-name] div.btn-open-row";
	const MANAGED_ROW_ACTION = 'div.btn-open-row[data-st-row-action]';
	let keyboardRow = null;
	const densityControls = new WeakMap();

	function isDisabled(control) {
		return Boolean(control.closest('[inert], [aria-disabled="true"], [disabled], .disabled'));
	}

	function enhanceRowActions(formGrid) {
		formGrid.querySelectorAll(ROW_ACTION).forEach(control => {
			if (control.closest(".form-grid") !== formGrid || isDisabled(control) ||
				control.hasAttribute("role") || control.hasAttribute("tabindex")) return;
			control.setAttribute("data-st-row-action", "");
			control.setAttribute("role", "button");
			control.tabIndex = 0;
			if (!control.hasAttribute("aria-labelledby") && !control.getAttribute("aria-label")) {
				control.setAttribute("aria-label", __("Open row details"));
			}
		});
	}

	function handleRowKeys(event) {
		const action = event.target?.closest?.(MANAGED_ROW_ACTION);
		if (!action || !["Enter", " "].includes(event.key) || event.defaultPrevented ||
			event.altKey || event.ctrlKey || event.metaKey) return;
		// The upstream action has a click listener, and some versions also
		// handle Enter on its parent. Capture so we never toggle twice.
		event.preventDefault();
		event.stopPropagation();
		if (event.repeat || isDisabled(action)) return;
		const row = action.closest(".grid-row");
		if (!row) return;
		keyboardRow = { action, row, editor: null, started: Date.now() };
		action.click();
		schedule();
	}

	function manageKeyboardFocus() {
		if (!keyboardRow) return;
		const { action, row, editor, started } = keyboardRow;
		if (!action.isConnected || !row.isConnected || isDisabled(action)) {
			keyboardRow = null;
			return;
		}
		if (row.classList.contains("grid-row-open")) {
			if (editor) return;
			const expanded = row.querySelector(".form-in-grid");
			if (!expanded?.getClientRects().length) return;
			keyboardRow.editor = expanded;
			if (document.activeElement === document.body || document.activeElement === action) {
				expanded.querySelector(".grid-collapse-row")?.focus({ preventScroll: true });
			}
		} else if (editor) {
			if ((document.activeElement === document.body || editor.contains(document.activeElement)) &&
				action.getClientRects().length) action.focus({ preventScroll: true });
			keyboardRow = null;
		} else if (Date.now() - started > 800) {
			keyboardRow = null;
		}
	}

	function densityProfile(formGrid) {
		const frm = window.cur_frm;
		const field = formGrid.closest('.frappe-control[data-fieldtype="Table"]')?.getAttribute("data-fieldname");
		let profile;
		if (frm?.doctype === "Stock Entry" && field === "items") profile = "stock-movements";
		if (frm?.doctype === "BOM" && field === "exploded_items") profile = "bom-exploded";
		if (!profile) return null;
		const grid = frm.fields_dict?.[field]?.grid;
		if (!grid?.wrapper?.[0]?.contains(formGrid) || (grid.form_grid?.[0] && grid.form_grid[0] !== formGrid)) return null;
		// Frappe derives pinned offsets from its own column widths. Keep
		// native geometry when the user configured any pinned data column.
		return grid.visible_columns?.some(([df]) => Number(df?.sticky) === 1) ? null : profile;
	}

	function setDensity(container, state, full) {
		container.toggleAttribute("data-st-full-widths", full);
		state.button.textContent = full ? __("Fit columns") : __("Show full widths");
	}

	function enhanceDensity(formGrid) {
		const container = formGrid.parentElement;
		if (!container?.classList.contains("form-grid-container")) return;
		let state = densityControls.get(container);
		const profile = densityProfile(formGrid);
		if (!profile) {
			if (state) {
				state.button.remove();
				container.removeAttribute("data-st-column-profile");
				container.removeAttribute("data-st-full-widths");
				densityControls.delete(container);
			}
			return;
		}
		if (!state) {
			const button = document.createElement("button");
			button.type = "button";
			button.className = "btn btn-default btn-xs st-grid-density-toggle";
			state = { button };
			densityControls.set(container, state);
			container.setAttribute("data-st-column-profile", profile);
			container.insertBefore(button, formGrid);
			setDensity(container, state, false);
			button.addEventListener("click", () => {
				setDensity(container, state, !container.hasAttribute("data-st-full-widths"));
			});
		}
	}

	function useFullWidthsForResize(event) {
		if (event.button !== 0) return;
		const handle = event.target?.closest?.(".grid-col-resize-handle");
		const container = handle?.closest(".form-grid")?.parentElement;
		const state = container && densityControls.get(container);
		// Switch before native mousedown so it reads and writes actual widths.
		if (state && !container.hasAttribute("data-st-full-widths")) setDensity(container, state, true);
	}

	function refresh() {
		document.querySelectorAll(".form-grid").forEach(formGrid => {
			enhanceGrid(formGrid);
			enhanceRowActions(formGrid);
			enhanceDensity(formGrid);
		});
		manageKeyboardFocus();
	}

	function schedule() {
		if (pending !== null) return;
		pending = setTimeout(() => {
			pending = null;
			refresh();
		}, 45);
	}

	function related(record) {
		const el = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
		if (record.type === "attributes") return keyboardRow?.row === el;
		if (!el?.closest?.(".form-grid")) {
			return Array.from(record.addedNodes || []).some(node =>
				node.nodeType === 1 && (node.matches?.(".form-grid") || node.querySelector?.(".form-grid"))
			);
		}
		// Inserting our own repaired checkbox is an expected, terminal
		// mutation. Do not schedule again for those nodes.
		return Array.from(record.addedNodes || []).some(node =>
			node.nodeType === 1 && !node.classList?.contains("st-repaired-grid-row-check")
		) || Array.from(record.removedNodes || []).some(node =>
			node.nodeType === 1 && !node.classList?.contains("st-repaired-grid-row-check")
		);
	}

	function start() {
		refresh();
		if (!observer && document.body && typeof MutationObserver !== "undefined") {
			observer = new MutationObserver(records => {
				if (records.some(related)) schedule();
			});
			observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
		}
	}

	document.addEventListener?.("keydown", handleRowKeys, true);
	document.addEventListener?.("mousedown", useFullWidthsForResize, true);
	$(document)
		.off("page-change.st-grid-row-selection sidebar_setup.st-grid-row-selection")
		.on("page-change.st-grid-row-selection", () => { keyboardRow = null; schedule(); })
		.on("sidebar_setup.st-grid-row-selection", schedule);
	$(function () {
		start();
		if (typeof frappe.after_ajax === "function") frappe.after_ajax(schedule);
	});

	// Explicit diagnostic to distinguish permission/read-only from a
	// missing rendered selector in the live browser.
	window.saas_theme = window.saas_theme || {};
	window.saas_theme.grid_row_selection = { refresh };
})();
