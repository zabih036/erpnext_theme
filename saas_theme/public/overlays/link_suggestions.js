/*
 * Restore native Link suggestions in standard forms, dialogs and expanded grid editors.
 *
 * WHY: Awesomplete owns its <ul> inside the field. The theme's expanded
 * child-row sheet clips its .grid-form-body (overflow-y:auto/x:hidden) and
 * accordion sections (overflow:hidden); Bootstrap dialogs similarly have
 * independently scrolling .modal-body. A high z-index INSIDE either clipped
 * subtree cannot show the list above the sheet/dialog.
 *
 * Move only the SAME native Awesomplete UL to body. For an expanded
 * native editor, also promote that UL to its own browser top layer.
 * This escapes transformed, clipped grid ancestors and avoids inheriting
 * their width constraints. The input/editor never move. Restore the UL
 * to its original parent on close; native selection handlers survive.
 *
 * Do not touch inline editable grid popups: grids/editor.js owns
 * their independent portal lifecycle.
 */
(() => {
	"use strict";

	if (window.__stOverlayLinkSuggestions) return;
	window.__stOverlayLinkSuggestions = true;

	const PORTAL_CLASS = "st-overlay-link-suggestions";
	const GRID_SELECTOR = ".form-in-grid.st-v7-grid-editor, .form-in-grid.st-grid-row-portal, .grid-row-open .form-in-grid";
	const FIELD_SELECTOR = '.frappe-control[data-fieldtype="Link"], .frappe-control[data-fieldtype="Dynamic Link"], .frappe-control[data-fieldtype="Autocomplete"]';
	const portals = new Map();
	// New Frappe Link Combobox has its own body panel and lifecycle.
	// Its awesomplete.ul compatibility shim is NOT a classic UL.
	const nativePanels = new Map();
	let frame = 0;
	let observer;

	function surfaceFor(input) {
		const dialog = input?.closest?.(".modal.show");
		if (dialog) {
			// Awesome Bar has its own Frappe popup/stacking contract.
			if (dialog.querySelector(".navbar-modal-wrapper")) return null;
			return { element: dialog, dialog: true };
		}
		const editor = input?.closest?.(GRID_SELECTOR);
		if (editor) {
			if (window.getComputedStyle(editor).visibility === "hidden") return null;
			return { element: editor, dialog: false };
		}
		const form = input?.closest?.(".form-page");
		if (form && !input.closest(".form-grid, .grid-field, .form-in-grid") &&
			!document.querySelector?.(".modal.show, .form-in-grid.st-v7-grid-editor:popover-open")) {
			return { element: form, dialog: false, normal: true };
		}
		return null;
	}

	function eligibleInput(input) {
		if (!(input instanceof HTMLInputElement) || !input.isConnected) return false;
		if (input.closest(".es-combobox") || input.closest(FIELD_SELECTOR)?.fieldobj?.combobox) return false;
		if (!input.closest(FIELD_SELECTOR) &&
			!(input.closest(".form-in-grid") && input.closest(".awesomplete") &&
				input.hasAttribute("data-target"))) return false;
		// An expanded GridRowForm can still be nested beneath .editable-row
		// during the first Frappe paint, before interaction_finish_v2 portals
		// its editor to <body>. Do not reject its Item Link as an inline cell.
		const surface = surfaceFor(input);
		if (!surface) return false;
		// Only truly inline grid cells belong to the existing v7 popup owner.
		if (input.closest(".form-grid .editable-row") && !input.closest(".form-in-grid")) {
			return false;
		}
		return true;
	}

	function ownList(input) {
		const wrapper = input.closest(".awesomplete");
		// Frappe BaseControl exposes wrapper.fieldobj; the Link instance
		// owns the exact Awesomplete list even when its DOM has moved.
		// Do not accidentally choose the background inline Item list.
		const field = input.closest(FIELD_SELECTOR)?.fieldobj;
		const native = field?.combobox ? null : field?.awesomplete?.ul;
		if (native?.isConnected && !native.closest?.(".es-combobox__panel") &&
			(field.input === input || field.$input?.[0] === input) &&
			!native.classList.contains("st-v7-inline-grid-popup")) return native;
		const controlled = input.getAttribute("aria-controls") || input.getAttribute("aria-owns");
		const list = controlled && document.getElementById(controlled);
		// Explicit native association survives relocation outside the wrapper.
		if (list?.matches?.("ul, [role='listbox']") && !list.closest?.(".es-combobox__panel") &&
			!list.classList.contains("st-v7-inline-grid-popup") &&
			(!portals.has(list) || portals.get(list).input === input)) return list;
		// Frappe creates Awesomplete while the GridRowForm is rendered. A
		// list can be a direct child of its wrapper, or a sibling placed in
		// the field's control-input area during the first focus cycle.
		const candidates = [
			...(wrapper ? Array.from(wrapper.children) : []),
			...Array.from(input.closest(".link-field, .control-input")?.querySelectorAll(
				".awesomplete > ul, .awesomplete > [role='listbox']"
			) || []),
		];
		return candidates.find(node => node.matches?.("ul, [role='listbox']") &&
			!node.closest?.(".es-combobox__panel")) || null;
	}

	function open(list) {
		if (!list || !list.isConnected || list.hasAttribute("hidden") ||
			list.classList.contains("hide")) return false;
		const computed = window.getComputedStyle(list);
		return computed.display !== "none" && computed.visibility !== "hidden";
	}

	function px(input, property, value) {
		input.style.setProperty(property, value, "important");
	}

	// Grid controllers may measure a collapsed input while the editor opens.
	// Use the visible field, never the tiny search/clear icon or a grid cell.
	function anchorRect(input) {
		const rect = input.getBoundingClientRect();
		if (rect.width >= 120 || !rect.height) return rect;
		const box = input.closest(".control-input, .link-field")?.getBoundingClientRect();
		return box?.width > rect.width && box.height > 0 ? box : rect;
	}

	function watchSize(meta, anchor, list) {
		if (!window.ResizeObserver) return;
		meta.resize = new ResizeObserver(schedule);
		meta.resize.observe(anchor);
		meta.resize.observe(list);
	}

	function placement(input, list) {
		const rect = anchorRect(input);
		if (!rect.width || !rect.height) return null;
		// The keyboard and pinch zoom can leave only part of the layout
		// viewport visible. Fixed menus use layout-viewport coordinates.
		const view = window.visualViewport;
		const x = view?.offsetLeft || 0, y = view?.offsetTop || 0;
		const viewportWidth = view?.width || document.documentElement.clientWidth || window.innerWidth;
		const viewportHeight = view?.height || document.documentElement.clientHeight || window.innerHeight;
		const margin = 10, gap = 5;
		const width = Math.max(1, Math.min(
			rect.width < 120 ? 190 : Math.round(rect.width), viewportWidth - margin * 2
		));
		const rtl = window.getComputedStyle(input).direction === "rtl";
		const anchorLeft = rtl ? rect.right - width : rect.left;
		const left = Math.max(x + margin, Math.min(Math.round(anchorLeft), x + viewportWidth - width - margin));
		const below = y + viewportHeight - rect.bottom - gap - margin;
		const above = rect.top - y - gap - margin;
		const flip = below < 150 && above > below;
		const available = Math.max(1, flip ? above : below);
		const maxHeight = Math.min(300, Math.floor(available));
		const top = flip
			? Math.max(y + margin, Math.round(rect.top - gap - Math.min(list.scrollHeight || 300, maxHeight)))
			: Math.round(rect.bottom + gap);

		return { width, left, top, maxHeight, rtl };
	}

	function position(list, meta) {
		const { input, surface } = meta;
		if (!input.isConnected || !surface.element?.isConnected || !open(list)) return;
		const box = placement(input, list);
		if (!box) return;
		const { width, left, top, maxHeight, rtl } = box;
		const stacking = Number.parseInt(window.getComputedStyle(surface.element).zIndex, 10);
		const z = surface.dialog
			? Math.max(20010, (Number.isFinite(stacking) ? stacking : 20000) + 10)
			: surface.normal ? 1100 : 15020; // Above grid or child sheet, below dialogs.
		px(list, "position", "fixed");
		// Neutralize browser popover auto-centering and intrinsic sizing.
		px(list, "margin", "0");
		px(list, "box-sizing", "border-box");
		px(list, "height", "auto");
		px(list, "min-height", "0");
		px(list, "direction", rtl ? "rtl" : "ltr");
		px(list, "top", top + "px");
		px(list, "left", left + "px");
		px(list, "right", "auto");
		px(list, "bottom", "auto");
		px(list, "width", width + "px");
		px(list, "min-width", width + "px");
		px(list, "max-width", width + "px");
		px(list, "max-height", maxHeight + "px");
		px(list, "z-index", String(z));
		px(list, "transform", "none");
		px(list, "translate", "none");
	}

	function restore(list) {
		const meta = portals.get(list);
		if (!meta) return;
		portals.delete(list);
		meta.resize?.disconnect();
		if (meta.topLayer) {
			if (list.matches(":popover-open")) list.hidePopover();
			if (meta.previousPopover == null) list.removeAttribute("popover");
			else list.setAttribute("popover", meta.previousPopover);
		}
		if (meta.parent.isConnected) {
			if (meta.marker.parentNode === meta.parent) meta.parent.insertBefore(list, meta.marker);
			else meta.parent.appendChild(list);
		} else list.remove();
		meta.marker.remove();
		list.classList.remove(PORTAL_CLASS, "st-overlay-from-modal");
		if (meta.style === null) list.removeAttribute("style");
		else list.setAttribute("style", meta.style);
	}

	function portal(input) {
		if (!eligibleInput(input)) return;
		const list = ownList(input);
		if (!list || !open(list) || list.classList.contains("st-v7-inline-grid-popup")) return;
		const surface = surfaceFor(input);
		if (!surface || (!surface.dialog && document.activeElement !== input)) return;
		const topLayer = !surface.dialog && !surface.normal &&
			surface.element.matches(":popover-open") &&
			typeof list.showPopover === "function" &&
			typeof list.hidePopover === "function";
		const known = portals.get(list);
		if (known) {
			if (known.input !== input || known.surface.element !== surface.element ||
				known.topLayer !== topLayer || (topLayer && !list.matches(":popover-open")) ||
				list.parentNode !== document.body) {
				// An async Link lookup may open just before GridRowForm enters
				// the browser top layer. Upgrade that existing body popup
				// to an independent body top-layer UL rather than leaving it behind.
				restore(list);
			} else {
				position(list, known);
				return;
			}
		}
		if (!list.parentNode) return;
		const parent = list.parentNode;
		const style = list.getAttribute("style");
		const previousPopover = topLayer ? list.getAttribute("popover") : null;
		const marker = document.createComment("st-overlay-native-awesomplete");
		const meta = { input, surface, parent, style, topLayer: false, marker };
		parent.insertBefore(marker, list);
		list.classList.add(PORTAL_CLASS);
		if (surface.dialog) list.classList.add("st-overlay-from-modal");
		// Move the list, never the input. Frappe's option click handlers
		// and Awesomplete.ul are attached to this same node.
		document.body.appendChild(list);
		position(list, meta);
		if (topLayer) {
			list.setAttribute("popover", "manual");
			try {
				list.showPopover();
				meta.topLayer = true;
				meta.previousPopover = previousPopover;
			} catch (_) {
				if (previousPopover == null) list.removeAttribute("popover");
				else list.setAttribute("popover", previousPopover);
			}
		}
		portals.set(list, meta);
		watchSize(meta, input, list);
		position(list, meta);
	}

	// The native Combobox owns selection, outside click, Escape, paging,
	// focus and removal. Never move its list, call its Awesomplete shim,
	// or replace its search/selection handlers. A promoted panel no longer
	// uses the original containing block. Anchor it to the owning trigger
	// even while focus is in the panel's search field.
	function positionNative(panel, meta) {
		const box = placement(meta.trigger, panel);
		if (!box) return;
		if (!meta.resize) watchSize(meta, meta.trigger, panel);
		panel.classList.add("st-native-link-anchored");
		for (const [key, value] of Object.entries({
			width: box.width, left: box.left, top: box.top, height: box.maxHeight,
		})) {
			const name = "--st-link-" + key;
			if (panel.style.getPropertyValue(name) !== value + "px")
				panel.style.setProperty(name, value + "px");
		}
	}

	function releaseNative(panel, meta) {
		nativePanels.delete(panel);
		meta.resize?.disconnect();
		panel.classList.remove("st-native-link-anchored");
		for (const key of ["width", "left", "top", "height"]) panel.style.removeProperty("--st-link-" + key);
		if (meta.promoted) {
			try { if (panel.matches(":popover-open")) panel.hidePopover(); } catch (_) {}
			if (meta.popover == null) panel.removeAttribute("popover");
			else panel.setAttribute("popover", meta.popover);
		}
		// Keep the closed-state class until the native exit animation removes
		// the element, so a demoted panel cannot flash behind its editor.
		if (panel.getAttribute("data-state") !== "closed") {
			panel.classList.remove("st-native-link-panel", "st-native-link-top-layer");
			panel.style.removeProperty("--st-native-link-z");
		}
	}

	function syncNativePanels() {
		// Older Frappe (and minimal unit-test DOMs) have no Combobox.
		if (typeof document.querySelector !== "function") return;
		const seen = new Set();
		for (const trigger of document.querySelectorAll(".es-combobox[aria-expanded='true'][aria-controls]")) {
			const field = trigger.closest(FIELD_SELECTOR);
			if (!field || trigger.classList.contains("es-combobox--multi")) continue;
			const panel = document.getElementById(trigger.getAttribute("aria-controls"));
			if (!panel?.matches(".es-combobox__panel") || panel.parentNode !== document.body ||
				panel.getAttribute("data-state") === "closed") continue;
			const dialog = trigger.closest(".modal.show");
			if (dialog?.querySelector(".navbar-modal-wrapper")) continue;
			const editor = trigger.closest(GRID_SELECTOR);
			const form = trigger.closest(".form-page, .form-layout, .std-form-layout, .form-grid");
			if (!dialog && !editor && !form) continue;
			const top = !dialog && !!editor?.matches(":popover-open") &&
				!document.querySelector(".modal.show:not(:has(.navbar-modal-wrapper))");
			const z = dialog ? Math.max(20010, (parseInt(window.getComputedStyle(dialog).zIndex, 10) || 20000) + 10) : 15020;
			let meta = nativePanels.get(panel);
			if (meta && (meta.trigger !== trigger || meta.top !== top)) {
				releaseNative(panel, meta);
				meta = null;
			}
			if (!meta) {
				meta = {trigger, top, promoted:false, popover:panel.getAttribute("popover")};
				nativePanels.set(panel, meta);
				panel.classList.add("st-native-link-panel");
				panel.style.setProperty("--st-native-link-z", String(z));
				if (top && typeof panel.showPopover === "function" && !panel.matches(":popover-open")) {
					const focus = document.activeElement;
					panel.classList.add("st-native-link-top-layer");
					panel.setAttribute("popover", "manual");
					try {
						panel.showPopover();
						meta.promoted = true;
						// Native search/keyboard focus must remain inside the same panel.
						if (focus && panel.contains(focus) && document.activeElement !== focus) focus.focus({preventScroll:true});
					} catch (_) {
						panel.classList.remove("st-native-link-top-layer");
						if (meta.popover == null) panel.removeAttribute("popover");
						else panel.setAttribute("popover", meta.popover);
					}
				}
			}
			if (editor || dialog) positionNative(panel, meta);
			seen.add(panel);
		}
		for (const [panel, meta] of Array.from(nativePanels)) {
			if (!seen.has(panel) || !meta.trigger.isConnected) releaseNative(panel, meta);
		}
	}

	function update() {
		frame = 0;
		syncNativePanels();
		for (const [list, meta] of Array.from(portals)) {
			const current = surfaceFor(meta.input);
			if (!meta.input.isConnected || !meta.surface.element?.isConnected ||
				!open(list) || !current || current.element !== meta.surface.element ||
				(!meta.surface.dialog && document.activeElement !== meta.input) ||
				!meta.input.getBoundingClientRect().width) {
				restore(list);
			} else {
				position(list, meta);
			}
		}
		const focused = document.activeElement;
		if (eligibleInput(focused)) portal(focused);

		// Frappe's search_link callback can open Awesomplete AFTER the
		// focus/open event and AFTER v7 reparents the GridRowForm. Search
		// only the two affected overlay surfaces for *visible native lists*,
		// rather than depending on the order of those asynchronous events.
		// Standard form Links are handled only through their focused input.
		for (const surface of document.querySelectorAll(
			".modal.show, body > .form-in-grid.st-v7-grid-editor, " +
			"body > .form-in-grid.st-grid-row-portal, .grid-row-open .form-in-grid"
		)) {
			for (const input of surface.querySelectorAll(".awesomplete > input")) {
				if (eligibleInput(input)) portal(input);
			}
		}
	}

	function schedule() {
		if (frame) return;
		frame = requestAnimationFrame(update);
	}

	function clearAll() {
		for (const list of Array.from(portals.keys())) restore(list);
		for (const [panel, meta] of Array.from(nativePanels)) releaseNative(panel, meta);
	}

	document.addEventListener("awesomplete-open", event => {
		if (eligibleInput(event.target)) {
			// Open event may fire while the original field code is still running.
			queueMicrotask(schedule);
			schedule();
		}
	}, true);

	document.addEventListener("awesomplete-close", event => {
		for (const [list, meta] of Array.from(portals)) {
			if (meta.input === event.target) restore(list);
		}
	}, true);

	document.addEventListener("focusin", event => {
		for (const [list, meta] of Array.from(portals)) {
			if (!meta.surface.dialog && meta.input !== event.target) restore(list);
		}
		if (eligibleInput(event.target) || portals.size || event.target?.closest?.(".es-combobox, .es-combobox__panel")) schedule();
	}, true);

	// A row editor can enter/leave the top layer after async Link results.
	document.addEventListener("toggle", event => {
		if (event.target?.matches?.(".form-in-grid")) schedule();
	}, true);

	document.addEventListener("input", event => {
		if (eligibleInput(event.target)) schedule();
	}, true);

	function repositionOpenMenus() {
		if (portals.size || nativePanels.size) schedule();
	}
	window.addEventListener("scroll", repositionOpenMenus, { capture: true, passive: true });
	window.addEventListener("resize", repositionOpenMenus, { passive: true });
	window.visualViewport?.addEventListener("resize", repositionOpenMenus, { passive: true });
	window.visualViewport?.addEventListener("scroll", repositionOpenMenus, { passive: true });
	document.addEventListener("transitionend", event => {
		if (event.target?.matches?.(".form-in-grid, .modal-dialog, .section-body")) repositionOpenMenus();
	}, true);

	document.addEventListener("keydown", event => {
		if (event.key === "Escape") schedule();
	}, true);

	// On a portaled list the input is in the editor but the option is
	// under body. Keep the input focused through pointer selection so
	// Frappe's async search callback and native Awesomplete click handler
	// can complete. Do not stop propagation or replace selection events.
	document.addEventListener("mousedown", event => {
		if (event.target?.closest?.("body > ." + PORTAL_CLASS +
			", ." + PORTAL_CLASS + ":popover-open")) {
			event.preventDefault();
		}
	}, true);

	// Native open/close can change [hidden] asynchronously; also restores
	// lists when a modal or editor is destroyed without a close event.
	function observe() {
		if (observer || !document.body || !window.MutationObserver) return;
		observer = new MutationObserver(records => {
			if (portals.size) {
				for (const [list, meta] of Array.from(portals)) {
					if (!list.isConnected || !meta.input.isConnected ||
						!meta.surface.element.isConnected || list.hasAttribute("hidden")) {
						restore(list);
					}
				}
			}
			if (records.some(record => {
				const target = record.target;
				if (record.type === "attributes") {
					if (target?.matches?.(".form-in-grid, .modal")) return true;
					if (["aria-expanded", "aria-controls", "data-state"].includes(record.attributeName) &&
						target?.matches?.(".es-combobox, .es-combobox__panel")) return true;
					return record.attributeName === "hidden" &&
						target?.matches?.("ul, [role='listbox']") &&
						(target.closest?.(".awesomplete") || portals.has(target));
				}
				if (nativePanels.size && record.removedNodes?.length) return true;
				return Array.from(record.addedNodes || []).some(node =>
					node.nodeType === 1 && (
						node.matches?.(".awesomplete, .modal.show, .form-in-grid, ul[role='listbox'], .es-combobox__panel") ||
						node.querySelector?.(".awesomplete, ul[role='listbox']")
					)
				);
			})) schedule();
		});
		observer.observe(document.body, {
			subtree: true, childList: true, attributes: true,
			attributeFilter: ["hidden", "class", "popover", "aria-expanded", "aria-controls", "data-state"],
		});
	}

	if (typeof window.$ === "function") {
		$(document).on("page-change.st_overlay_link_selector", clearAll);
	}
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", observe, { once: true });
	} else observe();

	// Non-mutating browser-console diagnostics.
	window.saas_theme = window.saas_theme || {};
	window.saas_theme.overlay_link_diagnostics = () => ({
		open_portals: portals.size,
		native_combobox_panels: nativePanels.size,
		surfaces: Array.from(portals.values()).map(meta =>
			meta.surface.dialog ? "modal" : meta.surface.normal ? "form" : "grid-editor"
		),
		menus: Array.from(portals, ([list, meta]) => ({
			field: meta.input.getAttribute("data-fieldname"),
			top_layer: meta.topLayer && list.matches(":popover-open"),
			body_portal: list.parentNode === document.body,
			input_rect: meta.input.getBoundingClientRect(),
			menu_rect: list.getBoundingClientRect(),
		})),
	});
})();
