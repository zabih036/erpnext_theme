/* Load the inline Link anchor after the form sidebar has initialized. */
(() => {
	"use strict";
	if (window.__saas_theme_inline_grid_popup_loader_v5__) return;
	window.__saas_theme_inline_grid_popup_loader_v5__ = true;

	const cssId = "saas-theme-inline-grid-popup-v5-css";
	if (!document.getElementById(cssId)) {
		const link = document.createElement("link");
		link.id = cssId;
		link.rel = "stylesheet";
		link.href = "/assets/saas_theme/grids/inline_link.css?v=5";
		document.head.appendChild(link);
	}

	const scriptId = "saas-theme-inline-grid-popup-v5-js";
	if (!document.getElementById(scriptId)) {
		const script = document.createElement("script");
		script.id = scriptId;
		script.src = "/assets/saas_theme/grids/inline_link.js?v=6";
		script.async = false;
		document.head.appendChild(script);
	}
})();
