(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.modalDate) return;

	/* Air Datepicker places each popup under a shared body-level host.
	   Its own z-index cannot escape that host's stacking context. Track
	   only the picker belonging to the focused modal Date/Datetime field;
	   never move the picker or change its native coordinates/events. */
	let modalDateInput = null;
	let modalDateLayer = null;
	const DATE_INPUT = '.frappe-control[data-fieldtype="Date"] input, .frappe-control[data-fieldtype="Datetime"] input';

	function clearModalDatePickerLayer() {
		if (!modalDateLayer) return;
		modalDateLayer.classList.remove("st-modal-datepicker-layer");
		modalDateLayer.style.removeProperty("--st-modal-datepicker-z");
		modalDateLayer = null;
	}

	function syncModalDatePickerLayer() {
		const input = modalDateInput;
		const modal = input?.closest?.(".modal.show");
		if (!input?.isConnected || !modal || typeof window.jQuery !== "function") {
			clearModalDatePickerLayer();
			modalDateInput = null;
			return;
		}
		const picker = window.jQuery(input).data("datepicker")?.$datepicker?.[0];
		// Air Datepicker can rewrite its class list during repositioning.
		// The host is stable; use the actual instance's active flag/element.
		const host = picker?.closest?.("#datepickers-container") ||
			(picker?.parentNode === document.body ? picker : null);
		if (!host?.isConnected || !picker.classList.contains("active")) {
			clearModalDatePickerLayer();
			return;
		}
		if (modalDateLayer !== host) clearModalDatePickerLayer();
		modalDateLayer = host;
		const z = (parseInt(window.getComputedStyle(modal).zIndex, 10) || 20000) + 10;
		host.style.setProperty("--st-modal-datepicker-z", String(z));
		host.classList.add("st-modal-datepicker-layer");
	}


	function focus(input) {
		if (!input?.matches?.(DATE_INPUT) || !input.closest(".modal.show")) return false;
		modalDateInput = input;
		return true;
	}

	function reset() {
		clearModalDatePickerLayer();
		modalDateInput = null;
	}

	theme.modalDate = { focus, reset, sync: syncModalDatePickerLayer };
})();
