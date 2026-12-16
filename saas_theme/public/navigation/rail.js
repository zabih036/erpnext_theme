/* Workspace rail, sidebar state and route changes. */
frappe.provide("saas_theme.sidebar");

saas_theme.sidebar = {
	rail_built: false,

	init() {
		this.restore_rail_state();
		this.build_workspace_rail();
		this.setup_user_menu();
		if (!this._listeners_bound) {
			this.listen_for_changes();
			this._listeners_bound = true;
		}
		this.toggle_rail_visibility();
	},

	/* ============================================
	   WORKSPACE RAIL
	   ============================================ */

	build_workspace_rail() {
		if (this.rail_built) return;

		const workspaces = this.get_workspaces();
		if (!workspaces.length) return;

		let icons_html = "";
		workspaces.forEach((ws) => {
			const icon_content = this.get_icon_for_workspace(ws);
			const escaped_label = frappe.utils.escape_html(ws.label);
			icons_html += `
				<div class="st-rail-item"
					data-workspace="${escaped_label}">
					<div class="st-rail-icon">
						${icon_content}
					</div>
					<span class="st-rail-label">${escaped_label}</span>
					<span class="st-rail-tooltip">${escaped_label}</span>
				</div>`;
		});

		const search_svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>`;
		const chevrons_svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>`;

		this.$rail = $(`
			<div class="st-workspace-rail">
				<div class="st-rail-search">
					<div class="st-rail-search-btn" title="${__("Search workspaces")}">
						${search_svg}
					</div>
					<div class="st-rail-search-box">
						${search_svg}
						<input type="text" placeholder="${__("Search")}" spellcheck="false">
						<span class="st-rail-search-clear" title="${__("Clear")}">&times;</span>
					</div>
				</div>
				<div class="st-rail-top">
					${icons_html}
				</div>
				<div class="st-rail-empty">${__("No workspaces found")}</div>
				<div class="st-rail-bottom">
					<div class="st-rail-toggle" title="${__("Expand / collapse")}">
						${chevrons_svg}
					</div>
				</div>
				<div class="st-rail-resizer"></div>
			</div>
		`);

		$(".body-sidebar-container").before(this.$rail);

		// Click handler
		this.$rail.find(".st-rail-item").on("click", function () {
			const ws_name = $(this).data("workspace");
			saas_theme.sidebar.switch_workspace(ws_name);
		});

		// Tooltips — move to body and position with JS
		this.$rail.find(".st-rail-tooltip").each(function () {
			$(this).appendTo("body");
		});

		this.$rail.find(".st-rail-item").on("mouseenter", function () {
			// Labels are visible in expanded mode — no tooltip needed
			if (document.body.classList.contains("st-rail-expanded")) return;

			const label = $(this).data("workspace");
			const $tip = $("body > .st-rail-tooltip").filter(function () {
				return $(this).text().trim() === label;
			});
			if (!$tip.length) return;

			const rect = this.getBoundingClientRect();
			$tip.css({
				top: rect.top + rect.height / 2 - $tip.outerHeight() / 2,
				left: rect.right + 10,
			}).addClass("visible");
		}).on("mouseleave", function () {
			$("body > .st-rail-tooltip").removeClass("visible");
		});

		this.setup_rail_search();
		this.setup_rail_toggle();
		this.setup_rail_resizer();

		this.rail_built = true;
		this.update_rail_active();
	},

	/* ============================================
	   RAIL EXPAND / COLLAPSE + SEARCH
	   ============================================ */

	restore_rail_state() {
		let expanded = false;
		try {
			expanded = localStorage.getItem("st_rail_expanded") === "1";
		} catch (e) {
			// localStorage unavailable — stay collapsed
		}
		$("body").toggleClass("st-rail-expanded", expanded);
	},

	set_rail_expanded(expanded) {
		$("body").toggleClass("st-rail-expanded", !!expanded);
		try {
			localStorage.setItem("st_rail_expanded", expanded ? "1" : "0");
		} catch (e) {
			// non-persistent, still works for the session
		}
		$("body > .st-rail-tooltip").removeClass("visible");
		if (!expanded && this.$rail) {
			// Collapsing hides the search box — drop any active filter with it
			this.$rail.find(".st-rail-search-box input").val("");
			this.filter_rail("");
		}
	},

	setup_rail_toggle() {
		const me = this;
		this.$rail.find(".st-rail-toggle").on("click", () => {
			me.set_rail_expanded(!$("body").hasClass("st-rail-expanded"));
		});
	},

	setup_rail_search() {
		const me = this;
		const $input = this.$rail.find(".st-rail-search-box input");

		// Collapsed mode: the search icon expands the rail and focuses the input
		this.$rail.find(".st-rail-search-btn").on("click", () => {
			me.set_rail_expanded(true);
			setTimeout(() => $input.trigger("focus"), 220);
		});

		$input.on("input", () => me.filter_rail($input.val()));

		$input.on("keydown", (e) => {
			if (e.key === "Escape") {
				$input.val("");
				me.filter_rail("");
				$input.trigger("blur");
			} else if (e.key === "Enter") {
				const $first = me.$rail.find(".st-rail-item:not(.st-rail-hidden)").first();
				if ($first.length) $first.trigger("click");
			}
		});

		this.$rail.find(".st-rail-search-clear").on("click", () => {
			$input.val("");
			me.filter_rail("");
			$input.trigger("focus");
		});
	},

	filter_rail(query) {
		if (!this.$rail) return;
		const q = (query || "").toLowerCase().trim();
		let visible = 0;

		this.$rail.find(".st-rail-item").each(function () {
			const ws = String($(this).data("workspace") || "").toLowerCase();
			const match = !q || ws.includes(q);
			$(this).toggleClass("st-rail-hidden", !match);
			if (match) visible++;
		});

		this.$rail.toggleClass("st-filtering", !!q);
		this.$rail.find(".st-rail-empty").toggleClass("visible", !!q && visible === 0);
	},

	setup_rail_resizer() {
		const me = this;
		const rail = this.$rail[0];
		const MIN = 60;
		const MAX = 184;

		this.$rail.find(".st-rail-resizer").on("mousedown", function (e) {
			e.preventDefault();
			const start_x = e.clientX;
			const start_w = rail.getBoundingClientRect().width;
			$("body").addClass("st-rail-resizing");

			const on_move = (ev) => {
				const w = Math.min(MAX, Math.max(MIN, start_w + (ev.clientX - start_x)));
				rail.style.width = w + "px";
				rail.style.minWidth = w + "px";
			};

			const on_up = () => {
				$(document).off("mousemove", on_move).off("mouseup", on_up);
				$("body").removeClass("st-rail-resizing");
				const w = rail.getBoundingClientRect().width;
				rail.style.width = "";
				rail.style.minWidth = "";
				// Snap to the nearest state
				me.set_rail_expanded(w > (MIN + MAX) / 2);
			};

			$(document).on("mousemove", on_move).on("mouseup", on_up);
		});
	},

	get_workspaces() {
		const icons = frappe.boot.desktop_icons || [];
		const sidebar_items = frappe.boot.workspace_sidebar_item || {};

		return icons.filter((icon) => {
			return (
				icon.hidden !== 1 &&
				icon.link_type === "Workspace Sidebar" &&
				sidebar_items[icon.label.toLowerCase()]
			);
		});
	},

	get_icon_for_workspace(ws) {
		const sidebar_data = frappe.boot.workspace_sidebar_item[ws.label.toLowerCase()];
		if (sidebar_data && sidebar_data.header_icon) {
			return frappe.utils.icon(sidebar_data.header_icon, "md", "", "", "", true);
		}

		const letter = ws.label.charAt(0).toUpperCase();
		return `<span class="st-rail-initials">${letter}</span>`;
	},

	switch_workspace(workspace_name) {
		if (!workspace_name) return;
		frappe.app.sidebar.setup(workspace_name);
		this.update_rail_active();
	},

	update_rail_active() {
		const current = (frappe.app.sidebar.sidebar_title || "").toLowerCase();

		$(".st-rail-item").removeClass("active");
		$(".st-rail-item").each(function () {
			const ws = $(this).data("workspace");
			if (ws && ws.toLowerCase() === current) {
				$(this).addClass("active");
			}
		});
	},

	toggle_rail_visibility() {
		if (!this.$rail) return;

		const sidebar_visible = $(".body-sidebar-container").is(":visible");
		const page = frappe.container?.page?.page;
		const hide = page?.hide_sidebar;

		if (sidebar_visible && !hide) {
			this.$rail.show();
			$("body").addClass("st-dual-sidebar");
		} else {
			this.$rail.hide();
			$("body").removeClass("st-dual-sidebar");
		}
	},

	ensure_sidebar_content() {
		// If sidebar panel is visible but has no items, force a re-setup
		const $top = $(".body-sidebar .body-sidebar-top");
		if (!$top.length) return;

		const has_items = $top.find(".standard-sidebar-item").length > 0;
		if (has_items) return;

		// Try to find the right workspace for the current route
		const route = frappe.get_route();
		if (!route || !route.length) return;

		const entity = route.length >= 2 ? route[1] : route[0];
		if (!entity || !frappe.app.sidebar) return;

		// Check if entity maps to a workspace
		const sidebars = frappe.app.sidebar.get_workspace_sidebars
			? frappe.app.sidebar.get_workspace_sidebars(entity)
			: [];

		if (sidebars.length) {
			frappe.app.sidebar.setup(sidebars[0]);
		} else if (frappe.app.sidebar.sidebar_title) {
			// Re-setup current sidebar to force re-render
			frappe.app.sidebar.setup(frappe.app.sidebar.sidebar_title);
		}
	},

	listen_for_changes() {
		const me = this;

		$(document).on("sidebar_setup", () => {
			setTimeout(() => {
				me.update_rail_active();
				me.toggle_rail_visibility();
			}, 50);
		});

		$(document).on("page-change", () => {
			setTimeout(() => {
				me.update_rail_active();
				me.toggle_rail_visibility();
				me.ensure_sidebar_content();
			}, 100);
		});

		$(document).on("form-refresh", () => {
			setTimeout(() => {
				me.toggle_rail_visibility();
				me.ensure_sidebar_content();
			}, 200);
		});
	},
};
