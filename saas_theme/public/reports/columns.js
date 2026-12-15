(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.reportColumns) return;

	/* Query Report uses fixed widths supplied by the report definition.
	   The theme's readable font is wider than those legacy defaults.
	   Expand via the native DataTable column/style API, not independent
	   CSS widths. Measure rendered (already permission-filtered) text.
	   Preserve manual widths, utility cells, row height and report data. */
	const fittedReportTables = new WeakMap();
	function fitReportColumnWidths(table) {
		if (!table?.wrapper?.closest?.("#page-query-report") ||
			!table.wrapper.getBoundingClientRect().width || !table.wrapper.getBoundingClientRect().height ||
			table.options?.layout !== "fixed" ||
			typeof table.style?.refreshColumnWidth !== "function" ||
			typeof table.style?.setBodyStyle !== "function") return;
		const columns = table.datamanager?.getColumns?.();
		const header = table.header?.querySelector?.(".dt-row-header");
		const body = table.bodyScrollable;
		if (!Array.isArray(columns) || !header || !body) return;
		if (fittedReportTables.get(table) === header) return;
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const measure = (element, text) => {
			const style = window.getComputedStyle(element);
			ctx.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
			return Math.ceil(ctx.measureText(String(text || "").trim()).width);
		};
		let changed = false;
		for (const col of columns) {
			if (["_rowIndex", "_checkbox"].includes(col.id) || col.resizable === false ||
				table.resizedColumnWidths?.has?.(col.id) || !Number.isFinite(Number(col.colIndex))) continue;
			const label = header.querySelector(`.dt-cell--col-${col.colIndex} .dt-cell__content`);
			if (!label) continue;
			const title = String(label.textContent || col.name || "").trim();
			if (!title) continue;
			// Header allowance includes padding and the native dropdown/sort affordance.
			let target = Math.max(86, Math.min(650, measure(label,title) + 44));
			const cells = body.querySelectorAll(`.dt-cell--col-${col.colIndex} .dt-cell__content`);
			for (const cell of Array.from(cells).slice(0,30)) {
				const value = String(cell.textContent || "").trim();
				if (value) target = Math.max(target, Math.min(440, measure(cell,value) + 26));
			}
			if (target > Number(col.width || 0)) { col.width = target; changed = true; }
		}
		fittedReportTables.set(table, header);
		if (changed) {
			table.style.refreshColumnWidth();
			table.style.setBodyStyle();
		}
	}

	theme.reportColumns = { fit: fitReportColumnWidths };
})();
