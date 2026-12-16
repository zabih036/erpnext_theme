/* Startup order is shared by profile, child tables, header search and reports.
 * Preserve the established element IDs across Desk route changes. */
(function () {
	"use strict";

	function stylesheet(id, href) {
		if (document.getElementById(id)) return;
		const link = document.createElement("link");
		link.id = id;
		link.rel = "stylesheet";
		link.href = href;
		document.head.appendChild(link);
	}

	function controller(id, src) {
		if (document.getElementById(id)) return;
		const script = document.createElement("script");
		script.id = id;
		script.src = src;
		script.defer = true;
		document.head.appendChild(script);
	}

	stylesheet("st-stability-refinement-v3-css", "/assets/saas_theme/core/stability.css?v=3");
	controller("st-stability-refinement-v3-js", "/assets/saas_theme/core/stability.js?v=2");
	controller("st-ui-precision-v4-js", "/assets/saas_theme/navigation/profile.js?v=1");
	stylesheet("st-child-table-precision-v5-css", "/assets/saas_theme/grids/child_table.css?v=2");
	controller("st-child-table-precision-v5-js", "/assets/saas_theme/grids/child_table.js?v=1");
	stylesheet("st-ui-precision-v6-css", "/assets/saas_theme/inputs/checkbox_state.css?v=2");
	stylesheet("st-inline-search-css", "/assets/saas_theme/navigation/inline_search.css?v=1");
	stylesheet("st-report-filters-css", "/assets/saas_theme/reports/filters.css?v=2");
	controller("st-ui-precision-v6-js", "/assets/saas_theme/navigation/inline_search.js?v=1");
	controller("st-ui-precision-v6-2-js", "/assets/saas_theme/navigation/search_results.js?v=1");
})();
