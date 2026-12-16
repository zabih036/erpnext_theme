(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.reportFilters) return;

	function clean_text(value) {
		return String(value || "").replace(/\s+/g, " ").trim();
	}

	function repair_report_filter_grid() {
		const $page = $("#page-query-report:visible").first();
		if (!$page.length) return;

		const $form = $page.find(".page-form").first();
		if (!$form.length) return;
		$form.addClass("st-report-filter-grid");

		// Date placeholders disappear as soon as a value is set. Use the
		// configured translated field label, preserving the native control.
		for (const control of window.frappe?.query_report?.filters || []) {
			const df = control.df;
			const wrapper = control.$wrapper?.[0];
			const input = control.$input?.[0];
			if (!wrapper || !input || !["Date", "Datetime", "DateRange"].includes(df?.fieldtype)
				|| !df.label || !$form[0].contains(wrapper)) continue;
			const label = __(df.label);
			if (wrapper.dataset.stReportDate !== label) wrapper.dataset.stReportDate = label;
			if (!input.hasAttribute("aria-label")) input.setAttribute("aria-label", label);
		}

		const $check_area = $form.children(".check-filter-area");
		if ($check_area.length) $check_area.addClass("st-report-check-grid");

		try {
			frappe.query_report?.$collapse_button?.addClass("st-report-filter-collapse");
		} catch (e) {
			// Report remains usable without the optional collapse marker.
		}
	}

	function repair_report_column_filters() {
		$("#page-query-report .report-wrapper .datatable").each(function () {
			const $table = $(this);
			const $headers = $table.find(".dt-row-header .dt-cell");
			$table.find(".dt-row-filter").each(function () {
				$(this)
					.find(".dt-cell")
					.each(function (index) {
						const $cell = $(this);
						const $input = $cell.find("input.dt-filter, .dt-filter").first();
						if (!$input.length) return;

						const $header = $headers.eq(index);
						const header_text = clean_text($header.text());
						const width = $header.length ? $header.get(0).getBoundingClientRect().width : 0;
						const utility =
							!header_text ||
							width < 72 ||
							/^(no\.?|#|sr\.?|select)$/i.test(header_text);

						$cell.toggleClass("st-filter-utility-cell", utility);
						if (utility) {
							$input.attr({ tabindex: "-1", "aria-hidden": "true" }).val("");
						} else {
							$input.removeAttr("aria-hidden").removeAttr("tabindex");
							if (!$input.attr("placeholder")) $input.attr("placeholder", header_text);
							$input.attr("aria-label", __("Filter {0}", [header_text]));
						}
					});
			});
		});
	}

	// Frappe DataTable owns column widths via its generated
	// .dt-cell__content--col-N stylesheet. Applying header widths to the
	// *outer* filter cells breaks alignment when columns are resized or rerendered.
	// Remove only old theme-authored important inline overrides from cached DOM.
	function restore_native_filter_geometry(filter_cell, input) {
		if (!filter_cell || !input) return;

		["width", "min-width", "max-width", "flex-basis"].forEach((property) => {
			if (filter_cell.style.getPropertyPriority(property) === "important") {
				filter_cell.style.removeProperty(property);
			}
		});

		const content = filter_cell.querySelector(".dt-cell__content");
		if (content) {
			["width", "max-width", "box-sizing"].forEach((property) => {
				if (content.style.getPropertyPriority(property) === "important") {
					content.style.removeProperty(property);
				}
			});
		}

		["display", "width", "min-width", "max-width", "box-sizing"].forEach((property) => {
			if (input.style.getPropertyPriority(property) === "important") {
				input.style.removeProperty(property);
			}
		});
	}

	function repair_report_filter_row() {
		document.querySelectorAll("#page-query-report .report-wrapper .datatable").forEach((table) => {
			const header_map = new Map();
			table.querySelectorAll(".dt-row-header .dt-cell[data-col-index]").forEach((header) => {
				header_map.set(String(header.getAttribute("data-col-index")), header);
			});

			table.querySelectorAll(".dt-row-filter input.dt-filter[data-col-index]").forEach((input) => {
				const col_index = String(input.getAttribute("data-col-index"));
				const header = header_map.get(col_index);
				const filter_cell = input.closest(".dt-cell");
				if (!header || !filter_cell) return;

				restore_native_filter_geometry(filter_cell, input);
				const header_text = clean_text(header.textContent || "");
				const utility = !header_text || /^(no\.?|#|sr\.?|select)$/i.test(header_text);
				filter_cell.classList.toggle("st-v62-filter-utility", utility);
				if (utility) return;
				input.setAttribute("placeholder", __("Filter"));
				input.setAttribute("aria-label", __("Filter {0}", [header_text]));
			});
		});
	}

	theme.reportFilters = { repair_report_filter_grid, repair_report_column_filters, repair_report_filter_row };
})();
