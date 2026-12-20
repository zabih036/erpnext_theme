(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.gridEditor) return;

	const GRID_EDITOR_CLASS = "st-v7-grid-editor";
	const GRID_OWNER_CLASS = "st-v7-grid-owner";
	const GRID_POPUP_CLASS = "st-v7-inline-grid-popup";
	const editorPortals = new Map();
	const popupPortals = new Map();

	function isVisible(element) {
		if (!(element instanceof Element) || !element.isConnected) return false;
		if (element.hidden || element.classList.contains("hide")) return false;
		const style = window.getComputedStyle(element);
		return style.display !== "none" && style.visibility !== "hidden";
	}

	/* Expanded child editor: keep the original Frappe DOM hierarchy.
	   A body.appendChild(editor) disconnects/reconnects every Item control,
	   loses input focus, and breaks native GridRowForm ancestry. A native
	   manual popover promotes the SAME node into the browser top layer
	   WITHOUT reparenting it. The older body portal remains only as a
	   fallback for browsers lacking the Popover API. */
	function portalEditor(editor) {
		if (!(editor instanceof Element) || editorPortals.has(editor) || !isVisible(editor)) return;
		const owner = editor.closest(".grid-row");
		const parent = editor.parentNode;
		if (!owner || !parent) return;

		const usePopover = typeof editor.showPopover === "function" &&
			typeof editor.hidePopover === "function";
		const meta = { owner, parent, popover: false };
		owner.classList.add(GRID_OWNER_CLASS);
		editor.classList.add(GRID_EDITOR_CLASS);

		if (usePopover) {
			const originalPopover = editor.getAttribute("popover");
			editor.setAttribute("popover", "manual");
			try {
				editor.showPopover();
				meta.popover = true;
				meta.originalPopover = originalPopover;
				editorPortals.set(editor, meta);
				document.body.classList.add("st-v7-grid-editor-open");
				syncModalLayers();
				return;
			} catch (_) {
				// Unsupported popover context: use the legacy editor portal.
				if (originalPopover == null) editor.removeAttribute("popover");
				else editor.setAttribute("popover", originalPopover);
			}
		}

		// Compatibility fallback only. The supported Chromium/Firefox/Safari
		// route above never moves the editor or its Link field.
		const marker = document.createComment("saas-theme-v7-grid-editor");
		parent.insertBefore(marker, editor);
		meta.marker = marker;
		editorPortals.set(editor, meta);
		const focused = document.activeElement;
		const insideEditor = focused instanceof HTMLElement && editor.contains(focused);
		let selection = null;
		if (insideEditor && (
			focused instanceof HTMLInputElement ||
			focused instanceof HTMLTextAreaElement
		)) {
			try {
				selection = [focused.selectionStart, focused.selectionEnd, focused.selectionDirection];
			} catch (_) { /* Number/date fields have no selection range. */ }
		}
		document.body.appendChild(editor);
		if (insideEditor && focused.isConnected && document.activeElement !== focused) {
			try {
				focused.focus({ preventScroll: true });
				if (selection && selection[0] != null && selection[1] != null) {
					focused.setSelectionRange(...selection);
				}
			} catch (_) { /* Never break the row editor for focus recovery. */ }
		}
		document.body.classList.add("st-v7-grid-editor-open");
		syncModalLayers();
	}

	function restoreEditor(editor) {
		const meta = editorPortals.get(editor);
		if (!meta) return;
		if (meta.popover) {
			if (editor.matches(":popover-open")) editor.hidePopover();
			if (meta.originalPopover == null) editor.removeAttribute("popover");
			else editor.setAttribute("popover", meta.originalPopover);
			editor.style.removeProperty("visibility");
		} else if (meta.parent?.isConnected) {
			if (meta.marker?.parentNode === meta.parent) {
				meta.parent.insertBefore(editor, meta.marker);
				meta.marker.remove();
			} else meta.parent.appendChild(editor);
		} else {
			meta.marker?.remove();
			editor.remove();
		}
		editor.classList.remove(GRID_EDITOR_CLASS);
		meta.owner?.classList.remove(GRID_OWNER_CLASS);
		editorPortals.delete(editor);
		if (!editorPortals.size) document.body.classList.remove("st-v7-grid-editor-open");
	}

	function scanEditors() {
		document.querySelectorAll(".grid-row.grid-row-open .form-in-grid").forEach(portalEditor);
		for (const [editor, meta] of Array.from(editorPortals.entries())) {
			const pausedForDialog = meta.popover &&
				editor.style.getPropertyValue("visibility") === "hidden";
			if (!meta.owner?.isConnected || !meta.owner.classList.contains("grid-row-open") ||
				!editor.isConnected || (!isVisible(editor) && !pausedForDialog)) {
				restoreEditor(editor);
			}
		}
	}

	function restoreAllEditors() {
		for (const editor of Array.from(editorPortals.keys())) restoreEditor(editor);
	}

	/* Link Selector from a child-row editor must not close the row on dialog hide. */
	function selectorComesFromOpenGrid(target) {
		const row = window.frappe?.ui?.form?.get_open_grid_form?.();
		if (!row) return false;
		if (target?.doc?.name && row.doc?.name && target.doc.name === row.doc.name) return true;
		const input = target?.$input?.get?.(0) || target?.input;
		if (input instanceof Element && input.closest(`body > .form-in-grid.${GRID_EDITOR_CLASS}`)) return true;
		return Boolean(document.querySelector(`body > .form-in-grid.${GRID_EDITOR_CLASS}`));
	}

	function tagGridSelector(selector) {
		const dialog = selector?.dialog;
		if (!dialog) return;
		dialog.keep_grid_form_open = true;
		const wrapper = dialog.$wrapper?.get?.(0) || dialog.wrapper;
		if (wrapper instanceof Element) wrapper.classList.add("st-v7-grid-link-selector");
		setTimeout(syncModalLayers, 0);
		setTimeout(syncModalLayers, 50);
	}

	function patchLinkSelector() {
		const proto = window.frappe?.ui?.form?.LinkSelector?.prototype;
		if (!proto || proto.__stV7Patched || typeof proto.make !== "function") return;
		const originalMake = proto.make;
		proto.make = function () {
			const fromGrid = selectorComesFromOpenGrid(this.target);
			const result = originalMake.apply(this, arguments);
			if (fromGrid) tagGridSelector(this);
			return result;
		};
		proto.__stV7Patched = true;
	}

	function syncModalLayers() {
		const backdrops = Array.from(document.querySelectorAll("body > .modal-backdrop.show"));
		const modals = Array.from(document.querySelectorAll("body > .modal.show, body > .modal.fade.show"));
		backdrops.forEach((backdrop) => backdrop.classList.remove("st-v7-awesomebar-backdrop"));
		const awesome = modals.find((modal) => modal.querySelector(".navbar-modal-wrapper"));
		if (awesome && backdrops.length) backdrops[backdrops.length - 1].classList.add("st-v7-awesomebar-backdrop");

		// Popovers outrank CSS z-index, including ordinary Bootstrap dialogs.
		// Hide only the expanded row's top-layer presentation while a real
		// dialog is active, so native Link Selector / Advanced Search remains
		// clickable; restore it after that dialog is dismissed.
		let topDialog, topZ = -Infinity;
		for (const modal of modals) {
			if (modal.querySelector(".navbar-modal-wrapper")) continue;
			const z = Number(window.getComputedStyle(modal).zIndex) || 0;
			if (z >= topZ) {
				topDialog = modal;
				topZ = z;
			}
		}
		for (const [editor, meta] of editorPortals) {
			if (!meta.popover || !editor.isConnected) continue;
			// The dialog containing this grid owns its editor. Only a
			// different foreground dialog should cover the grid popover.
			const ownerDialog = meta.owner?.closest(".modal");
			const ownerClosed = ownerDialog && !ownerDialog.classList.contains("show");
			if (ownerClosed || (topDialog && !topDialog.contains(meta.owner))) {
				if (editor.matches(":popover-open")) editor.hidePopover();
				editor.style.setProperty("visibility", "hidden", "important");
			} else if (meta.owner?.classList.contains("grid-row-open")) {
				editor.style.removeProperty("visibility");
				if (!editor.matches(":popover-open")) {
					try { editor.showPopover(); }
					catch (_) { /* Row might already be tearing down. */ }
				}
			}
		}
	}

	/* Inline editable-grid Link popup. Frappe v16 moves the UL to .grid-field,
	   so resolve the REAL list there, then anchor it to input.getBoundingClientRect(). */
	function isInlineGridInput(input) {
		return Boolean(input instanceof HTMLInputElement && !input.closest(".es-combobox, .es-combobox__panel") && !input.closest(".form-in-grid") && input.closest(".form-grid .editable-row") && input.closest(".grid-static-col, .grid-field"));
	}

	function listIsOpen(list) {
		return isVisible(list) && !list.hasAttribute("hidden");
	}

	function findGridPopup(input) {
		if (!isInlineGridInput(input)) return null;
		const controlsId = input.getAttribute("aria-controls");
		if (controlsId) {
			const controlled = document.getElementById(controlsId);
			if (controlled?.matches?.("ul, [role='listbox']") && !controlled.closest?.(".es-combobox__panel")) return controlled;
		}
		const ownWrapper = input.parentElement?.classList.contains("awesomplete") ? input.parentElement : null;
		const own = ownWrapper ? Array.from(ownWrapper.children).find((node) => node.matches?.("ul, [role='listbox']")) : null;
		if (own) return own;
		const scope = input.closest(".grid-field") || input.closest(".grid-static-col");
		if (scope) {
			const candidates = Array.from(scope.querySelectorAll(".awesomplete > ul, .awesomplete > [role='listbox']"));
			return candidates.find(listIsOpen) || (candidates.length === 1 ? candidates[0] : null);
		}
		return null;
	}

	function setImportant(element, property, value) {
		element.style.setProperty(property, value, "important");
	}

	function clearPopupPosition(list) {
		["position", "top", "left", "right", "bottom", "width", "min-width", "max-width", "max-height", "transform", "translate", "margin"].forEach((property) => list.style.removeProperty(property));
	}

	// Frappe can briefly expose a narrow picker input. Use the larger
	// visible control/cell when present, without moving the native input.
	function inlineAnchorRect(input) {
		for (const selector of [".control-input-wrapper", ".frappe-control", ".grid-field", ".grid-static-col"]) {
			const rect = input.closest(selector)?.getBoundingClientRect();
			if (rect && rect.width >= 160 && rect.height > 0 && rect.height < 140) return rect;
		}
		return input.getBoundingClientRect();
	}

	function positionGridPopup(list, meta) {
		const input = meta?.input;
		if (!input?.isConnected || !listIsOpen(list)) return;
		const rect = inlineAnchorRect(input);
		if (!rect.width || !rect.height) return;

		const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
		const view = window.visualViewport;
		const x = view?.offsetLeft || 0, y = view?.offsetTop || 0;
		const viewportWidth = view?.width || document.documentElement.clientWidth || window.innerWidth;
		const viewportHeight = view?.height || layoutHeight;
		const gap = 5;
		const edge = 10;
		const width = Math.max(1, Math.min(Math.max(180, Math.round(rect.width)), viewportWidth - 2 * edge));
		const rtl = window.getComputedStyle(input).direction === "rtl";
		const left = Math.max(x + edge, Math.min(Math.round(rtl ? rect.right - width : rect.left), x + viewportWidth - width - edge));

		// Fixed coordinates are relative to the layout viewport. The visual
		// viewport is the part still visible after zoom or the phone keyboard.
		const firstY = y + edge;
		const lastY = Math.max(firstY, y + viewportHeight - edge);
		const clampY = value => Math.max(firstY, Math.min(value, lastY));
		const belowTop = clampY(Math.round(rect.bottom + gap));
		const aboveBottom = clampY(Math.round(rect.top - gap));
		const below = lastY - belowTop;
		const above = aboveBottom - firstY;
		const flip = below < Math.min(list.scrollHeight || 150, 150) && above > below;
		const maxHeight = Math.max(0, Math.min(300, Math.floor(flip ? above : below)));

		setImportant(list, "position", "fixed");
		setImportant(list, "top", flip ? "auto" : `${belowTop}px`);
		setImportant(list, "left", `${left}px`);
		setImportant(list, "right", "auto");
		setImportant(list, "bottom", flip ? `${layoutHeight - aboveBottom}px` : "auto");
		setImportant(list, "width", `${width}px`);
		setImportant(list, "min-width", `${width}px`);
		setImportant(list, "max-width", `${width}px`);
		setImportant(list, "max-height", `${maxHeight}px`);
		setImportant(list, "transform", "none");
		setImportant(list, "translate", "none");
		setImportant(list, "margin", "0");
	}

	function portalGridPopup(input, list) {
		if (!isInlineGridInput(input) || !listIsOpen(list) || list.classList.contains("st-overlay-link-suggestions")) return;
		if (popupPortals.has(list)) {
			positionGridPopup(list, popupPortals.get(list));
			return;
		}
		const parent = list.parentNode;
		if (!parent) return;
		const marker = document.createComment("saas-theme-v7-grid-popup");
		parent.insertBefore(marker, list);
		const meta = { input, parent, marker };
		popupPortals.set(list, meta);
		list.classList.add(GRID_POPUP_CLASS);
		document.body.appendChild(list);
		positionGridPopup(list, meta);
	}

	function restoreGridPopup(list) {
		const meta = popupPortals.get(list);
		if (!meta) return;
		list.classList.remove(GRID_POPUP_CLASS);
		clearPopupPosition(list);
		if (meta.parent?.isConnected) {
			if (meta.marker?.parentNode === meta.parent) {
				meta.parent.insertBefore(list, meta.marker);
				meta.marker.remove();
			} else meta.parent.appendChild(list);
		} else {
			meta.marker?.remove();
			list.remove();
		}
		popupPortals.delete(list);
	}

	function scanGridPopups() {
		document.querySelectorAll(".form-grid .editable-row input").forEach((input) => {
			if (!isInlineGridInput(input)) return;
			const list = findGridPopup(input);
			if (list && listIsOpen(list)) portalGridPopup(input, list);
		});
		for (const [list, meta] of Array.from(popupPortals.entries())) {
			if (!meta.input?.isConnected || !isInlineGridInput(meta.input) || !list.isConnected || !listIsOpen(list)) restoreGridPopup(list);
		}
	}

	function repositionGridPopups() {
		for (const [list, meta] of popupPortals.entries()) if (listIsOpen(list) && meta.input?.isConnected) positionGridPopup(list, meta);
	}

	function restoreAllGridPopups() {
		for (const list of Array.from(popupPortals.keys())) restoreGridPopup(list);
	}

	theme.gridEditor = {
		ownsInlinePopupGeometry: true,
		patchLinkSelector, scanEditors, restoreAllEditors, syncModalLayers,
		isInlineGridInput, scanGridPopups, repositionGridPopups, restoreAllGridPopups,
	};
})();
