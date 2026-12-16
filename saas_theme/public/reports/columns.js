(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.reportColumns) return;

	/* Query Report uses fixed widths supplied by the report definition.
	   The theme's readable font is wider than those legacy defaults.
	   Expand via the native DataTable column/style API, not independent
	   CSS widths. Measure rendered (already permission-filtered) text.
	   Preserve manual widths, checkboxes, row height and report data. */
	// Query Reports reuse their header when virtual rows are replaced. Observe
	// only content changes inside the active table, never our own style writes.
	const fittedReportTables = new WeakMap();
	function watchRows(table, header, body) {
		const old = fittedReportTables.get(table);
		if (old?.header === header && old.body === body) return false;
		old?.observer.disconnect();
		let frame = 0;
		const schedule = () => {
			if (frame || !body.isConnected) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				if (table.bodyScrollable === body && body.isConnected) fitReportColumnWidths(table, true);
			});
		};
		const observer = new MutationObserver(schedule);
		observer.observe(body, {subtree: true, childList: true, characterData: true});
		fittedReportTables.set(table, {header, body, observer});
		document.fonts?.ready.then(schedule);
		return true;
	}
	function fitReportColumnWidths(table, redraw = false) {
		if (!table?.wrapper?.closest?.("#page-query-report") ||
			!table.wrapper.getBoundingClientRect().width || !table.wrapper.getBoundingClientRect().height ||
			table.options?.layout !== "fixed" ||
			typeof table.style?.refreshColumnWidth !== "function" ||
			typeof table.style?.setBodyStyle !== "function") return;
		const columns = table.datamanager?.getColumns?.();
		const header = table.header?.querySelector?.(".dt-row-header");
		const body = table.bodyScrollable;
		if (!Array.isArray(columns) || !header || !body) return;
		if (!watchRows(table, header, body) && !redraw) return;
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const measure = (element, text) => {
			const style = window.getComputedStyle(element);
			ctx.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
			const spacing = parseFloat(style.letterSpacing) || 0;
			return Math.ceil(ctx.measureText(text).width + spacing * text.length);
		};
		let changed = false;
		for (const col of columns) {
			if (col.id === "_checkbox" || col.resizable === false ||
				table.resizedColumnWidths?.has?.(col.id) || !Number.isFinite(Number(col.colIndex))) continue;
			const label = header.querySelector(`.dt-cell--col-${col.colIndex} .dt-cell__content`);
			if (!label) continue;
			const title = String(label.textContent || col.name || "").trim();
			if (col.id === "_rowIndex") {
				const digits = String(table.datamanager.getRows?.().length || 1).length;
				const minimum = measure(label, "8".repeat(digits)) + 28;
				if (minimum > Number(col.width)) { col.width = minimum; changed = true; }
				continue;
			}
			if (!title) continue;
			// Header allowance includes padding and the native dropdown/sort affordance.
			let target = Math.max(86, Math.min(650, measure(label,title) + 44));
			const cells = body.querySelectorAll(`.dt-cell--col-${col.colIndex} .dt-cell__content`);
			for (const cell of cells) {
				if (target >= 650) break;
				if (!cell.clientWidth || cell.scrollWidth <= cell.clientWidth) continue;
				const value = cell.textContent.trim();
				if (!value) continue;
				// The actual overflow includes formatted links, tree indents
				// and padding. Reserve a small gutter beyond the last glyph.
				const overflow = cell.scrollWidth - cell.clientWidth;
				const rendered = Number(col.width || cell.clientWidth) + overflow + 8;
				const textWidth = measure(cell.querySelector("a, strong, b") || cell, value);
				target = Math.max(target, Math.min(650, Math.max(rendered, textWidth + 36)));
			}
			if (target > Number(col.width || 0)) { col.width = target; changed = true; }
		}
		if (changed) {
			table.style.refreshColumnWidth();
			table.style.setBodyStyle();
		}
	}

	theme.reportColumns = { fit: fitReportColumnWidths };
})();
