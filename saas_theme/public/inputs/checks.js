(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.checkFields) return;

	function repair_check_control(control) {
		if (!(control instanceof Element)) return;

		const input_area = control.querySelector(".checkbox .input-area");
		const disp_area = control.querySelector(".checkbox .disp-area");
		if (!input_area || !disp_area) return;

		const input = input_area.querySelector('input[type="checkbox"]');
		const input_hidden = input_area.classList.contains("hide");
		const disp_hidden = disp_area.classList.contains("hide");

		if (input_hidden && !disp_hidden) {
			input_area.setAttribute("aria-hidden", "true");
			disp_area.setAttribute("aria-hidden", "false");
			return;
		}

		if (disp_hidden && !input_hidden) {
			disp_area.setAttribute("aria-hidden", "true");
			input_area.setAttribute("aria-hidden", "false");
			return;
		}

		if (!input_hidden && !disp_hidden) {
			if (input?.disabled) {
				input_area.classList.add("hide");
				input_area.setAttribute("aria-hidden", "true");
				disp_area.classList.remove("hide");
				disp_area.setAttribute("aria-hidden", "false");
			} else {
				disp_area.classList.add("hide");
				disp_area.setAttribute("aria-hidden", "true");
				input_area.classList.remove("hide");
				input_area.setAttribute("aria-hidden", "false");
			}
		}
	}

	function repair_checkboxes(root = document) {
		const controls = root.querySelectorAll
			? root.querySelectorAll('.frappe-control[data-fieldtype="Check"]')
			: [];
		controls.forEach(repair_check_control);
	}

	theme.checkFields = { repair_checkboxes };
})();
