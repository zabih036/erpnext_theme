(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.journalEntry) return;

	const amounts = ["debit_in_account_currency", "credit_in_account_currency"];
	const rebuilt = new WeakSet();

	function currentJournal(frm) {
		if (frm !== window.cur_frm || frm?.doctype !== "Journal Entry" || !frm.doc) return false;
		const route = window.frappe?.get_route?.();
		return !route || (route[0] === "Form" && route[1] === "Journal Entry");
	}

	function editing(row) {
		return window.frappe.ui?.form?.editable_row === row || row.row?.hasClass?.("editable-row");
	}

	// Frappe caches the column list separately from each document's fields.
	// Recompute once for a new draft only if a selected, visible column was
	// omitted. Let Grid apply permissions, saved widths, order and sticky state.
	function rebuildMissingColumns(frm, grid, original, masked, permitted, flag) {
		if (!(frm.doc.__islocal || frm.is_new?.()) || rebuilt.has(frm.doc) ||
			typeof grid.reset_grid !== "function" || !grid.allow_on_grid_editing?.() ||
			!grid.visible_columns.length || grid.open_grid_row || grid.prevent_build ||
			grid.grid_rows.some(row => row && editing(row))) return;
		const saved = window.frappe.get_user_settings?.(frm.doctype, "GridView")?.["Journal Entry Account"];
		const selections = [saved, grid.user_defined_columns, grid.editable_fields].filter(list => list?.length);
		const missing = amounts.some(name => {
			if (grid.visible_columns.some(([df]) => df?.fieldname === name) ||
				masked.includes(name) || flag(grid.column_disp_overrides?.[name])) return false;
			const base = original[name];
			const parent = grid.docfields?.find(df => df.fieldname === name);
			const configured = selections.length
				? selections.every(list => list.some(df => df.fieldname === name && !flag(df.hidden)))
				: flag(base?.in_list_view) && flag(parent?.in_list_view);
			if (!configured || !base || !parent) return false;
			const fields = [base, parent, grid.fields_map?.[name] || parent];
			return fields.every(df => !flag(df.hidden) && permitted(df, frm.doc)) &&
				grid.grid_rows.every(row => {
					if (!row?.doc) return true;
					const df = row.docfields?.find(field => field.fieldname === name);
					return df && !flag(df.hidden) && permitted(df, row.doc);
				});
		});
		if (!missing) return;
		rebuilt.add(frm.doc);
		grid.reset_grid();
	}

	function staleControl(control, expected) {
		return control?.disp_status === "None" ||
			(control?.disp_status === "Read" && expected === "Write") ||
			(control?.disp_status === "Write" && expected === "Read") ||
			control?.$wrapper?.hasClass?.("hide-control") ||
			(expected === "Write" && control?.input_area?.classList?.contains("hide"));
	}

	/* Journal Entry account amounts: use the same native grid.toggle_display
	   path that restores the stale per-document metadata in Frappe v16.
	   The original doctype metadata is the authorization boundary, NOT a
	   potentially stale grid fields_map or cached visible_columns df.
	   Never alter the original metadata, calculated company-currency
	   fields, explicit column overrides or restricted rows. */
	function repairJournalEntryAmountColumns() {
		const frm = window.cur_frm;
		if (!currentJournal(frm) || frm.doc.reversal_of) return;
		const status = Number(frm.doc?.docstatus);
		const submitted = status === 1;
		const grid = frm.fields_dict?.accounts?.grid;
		if (!Array.isArray(grid?.visible_columns) || !Array.isArray(grid.grid_rows)) return;
		if (grid.last_docname && frm.docname && grid.last_docname !== frm.docname) return;
		if (grid.grid_rows.some(row => row?.doc?.parent && frm.doc.name &&
			row.doc.parent !== frm.doc.name)) return;
		// Do not imply a default account currency while a blank draft row
		// is waiting for the account lookup. Never write to the document.
		for (const row of grid.grid_rows) {
			if (!row) continue;
			const pending = status === 0 && !!row.doc && !row.doc.account_currency;
			for (const name of amounts) {
				const cell = row.columns?.[name]?.[0];
				if (!cell?.classList) continue;
				cell.classList.toggle("st-currency-pending", pending);
				cell.classList.toggle("st-empty-amount", pending && Number(row.doc[name] || 0) === 0);
			}
		}
		if (submitted) {
			if (grid.display_status !== "Read" || grid.is_editable?.()) return;
		} else if (status !== 0 || Number(frm.read_only) || !grid.is_editable?.() ||
			grid.display_status === "Read" || grid.display_status === "None") return;

		const frappe = window.frappe;
		const original = frappe?.meta?.docfield_map?.["Journal Entry Account"];
		const flag = value => value === true || Number(value) === 1;
		// A read-only field is valid for viewing a posted voucher. The draft
		// recovery must still never turn it into an editable control.
		const locked = df => !df || (!submitted && flag(df.read_only)) || flag(df.read_only_due_to_dependency) ||
			flag(df.hidden_due_to_dependency) || flag(df.disabled) || df.depends_on ||
			df.read_only_depends_on || flag(df.is_virtual) || df.get_status ||
			df.fieldtype !== "Currency";
		if (!original || typeof frm.get_perm !== "function") return;
		const masked = frappe.get_meta?.("Journal Entry Account")?.masked_fields || [];
		const access = submitted ? "read" : "write";
		const expected = submitted ? "Read" : "Write";
		const permitted = (df, doc) => {
			if (locked(df) || !frm.get_perm(df.permlevel || 0, access)) return false;
			if (submitted && (Number(doc.docstatus) !== 1 || flag(df.allow_on_submit))) return false;
			if (typeof frappe.perm?.get_field_display_status !== "function") return !submitted;
			return frappe.perm.get_field_display_status({...df, hidden:0}, doc, frm.perm) === expected;
		};
		if (!submitted) rebuildMissingColumns(frm, grid, original, masked, permitted, flag);
		for (const name of amounts) {
			const base = original[name];
			if (locked(base) || flag(base.hidden) || masked.includes(name) ||
				!frm.get_perm(base.permlevel || 0, access)) continue;
			// The expanded GridRowForm owns all child fields, not only the
			// selected inline columns. Repair its actual field and section
			// before evaluating the inline-column gate below.
			repairExpandedJournalAmount(grid, name, base, permitted, expected, flag);
			if (flag(grid.column_disp_overrides?.[name])) continue;
			if (!submitted && !grid.allow_on_grid_editing?.()) continue;
			const header = grid.visible_columns.find(([df]) => df?.fieldname === name)?.[0];
			// Honor the user's selected inline columns; do not add columns.
			if (!header || locked(header)) continue;
			const parent = grid.docfields?.find(df => df.fieldname === name);
			const mapped = grid.fields_map?.[name] || parent;
			if (!parent || locked(parent) || locked(mapped)) continue;
			const gridMeta = [...new Set([header, parent, mapped,
				grid.user_defined_columns?.find(df => df.fieldname === name)].filter(Boolean))];
			if (gridMeta.some(df => locked(df) || (df === base && flag(df.hidden)))) continue;

			if (submitted) {
				repairPostedCells(grid, name, base, gridMeta, permitted, flag);
				continue;
			}

			const rows = grid.grid_rows.filter(row => row?.doc);
			const candidates = [];
			let allSafe = true;
			for (const row of rows) {
				const rowDF = row.docfields?.find(df => df.fieldname === name);
				const column = row.columns?.[name] || row.columns_list?.find(col => col.df?.fieldname === name);
				const field = column?.field || row.on_grid_fields_dict?.[name];
				const expanded = row.grid_form?.fields_dict?.[name];
				const metadata = [...new Set([rowDF, column?.df, field?.df, expanded?.df].filter(Boolean))];
				if (!rowDF || metadata.some(locked)) { allSafe = false; continue; }
				if (!metadata.every(df => permitted(df, row.doc))) { allSafe = false; continue; }
				const hidden = metadata.some(df => flag(df.hidden));
				const active = editing(row);
				const area = active ? column?.field_area : column?.static_area;
				const areaHidden = area?.[0]?.style?.display === "none";
				const stale = hidden || staleControl(field, "Write") || staleControl(expanded, "Write");
				candidates.push({row, column, field, expanded, metadata, hidden, active, areaHidden, stale});
			}
			const gridStale = gridMeta.some(df => flag(df.hidden));
			if (!candidates.some(item => item.stale || item.areaHidden) && !gridStale) continue;
			// The native API repairs the parent document's metadata AND the
			// row copies (including newly created rows). Only use it when
			// every affected row is safe and it cannot mutate original meta.
			if ((gridStale || candidates.some(item => item.hidden)) && allSafe && rows.length &&
				gridMeta.every(df => df !== base) &&
				candidates.every(item => item.metadata.every(df => df !== base)) &&
				typeof grid.toggle_display === "function") {
				grid.toggle_display(name, true);
				gridMeta.forEach(df => { df.hidden = 0; });
			}
			for (const item of candidates) {
				if (!item.stale && !item.areaHidden && !gridStale) continue;
				const previous = item.metadata.filter(df => df !== base && flag(df.hidden)).map(df => [df, df.hidden]);
				previous.forEach(([df]) => { df.hidden = 0; });
				const controls = [...new Set([item.field, item.expanded].filter(Boolean))];
				if (controls.some(control => typeof control.get_status === "function" && control.get_status() !== "Write")) {
					previous.forEach(([df, value]) => { df.hidden = value; });
					continue;
				}
				for (const control of controls) {
					// Area visibility alone is independent of the current input value.
					if (!item.stale && !gridStale) continue;
					if (control.$input?.[0] && control.$input[0] === window.document?.activeElement) continue;
					control.refresh?.();
					if (control === item.field && control.$input) control.$input.addClass?.("input-sm");
				}
				if (item.expanded) item.row.grid_form?.layout?.refresh_sections?.();
				// Restore native inline/static area visibility, not CSS-forced
				// display. The framework still owns edit mode and input values.
				if (item.column && item.active) {
					if (!item.field) item.row.make_control?.(item.column);
					item.column.static_area?.toggle?.(false);
					item.column.field_area?.toggle?.(true);
					item.row.update_currency_symbol_in_grid_input?.(item.column.field, item.column.df);
				} else if (item.column) {
					item.column.static_area?.toggle?.(true);
					item.column.field_area?.toggle?.(false);
				}
			}
		}
	}

	// On submit Frappe can reuse the draft row with its static area still
	// hidden. Restore only the selected, readable cells. Let GridRow format
	// values in account currency and never activate a submitted input.
	function repairPostedCells(grid, name, base, gridMeta, permitted, flag) {
		for (const row of grid.grid_rows) {
			const column = row?.columns?.[name] || row?.columns_list?.find(col => col.df?.fieldname === name);
			const rowDF = row?.docfields?.find(df => df.fieldname === name);
			if (!row?.doc || !rowDF || !column?.static_area || !column.field_area) continue;
			const field = column.field || row.on_grid_fields_dict?.[name];
			const metadata = [...new Set([rowDF, column.df, field?.df].filter(Boolean))];
			const hidden = metadata.filter(df => df !== base && flag(df.hidden));
			const stale = hidden.length || column.static_area[0]?.style.display === "none" ||
				field?.disp_status === "None" || field?.disp_status === "Write";
			if (!stale || ![base, ...gridMeta, ...metadata].every(df => permitted(df, row.doc))) continue;
			const previous = hidden.map(df => [df, df.hidden]);
			hidden.forEach(df => { df.hidden = 0; });
			if (field && field.get_status?.() !== "Read") {
				previous.forEach(([df, value]) => { df.hidden = value; });
				continue;
			}
			column.field_area.toggle(false);
			column.static_area.toggle(true);
			row.refresh_field?.(name);
		}
	}

	/* A Frappe expanded GridRowForm refreshes fields AND their section
	   visibility. A section previously marked empty-section stays hidden
	   if only field.refresh() is called. Use its native layout refresh.
	   Do not unhide configured hidden fields, structural dependencies,
	   masked fields or fields without native permission. Never modify document values. */
	function repairExpandedJournalAmount(grid, name, base, permitted, expected, flag) {
		const frappe = window.frappe;
		for (const row of grid.grid_rows) {
			const form = row?.grid_form;
			const control = form?.fields_dict?.[name];
			if (!row?.doc || !control || !form.layout) continue;
			const rowDF = row.docfields?.find(df => df.fieldname === name);
			const metadata = [...new Set([rowDF, control.df].filter(Boolean))];
			if (!rowDF || ![base, ...metadata].every(df => permitted(df, row.doc))) continue;
			const section = control.$wrapper?.[0]?.closest?.(".form-section");
			const sectionControl = form.fields_dict?.sec_break1;
			const sectionDF = row.docfields?.find(df => df.fieldname === "sec_break1");
			const sectionOriginal = frappe.meta?.docfield_map?.["Journal Entry Account"]?.sec_break1;
			// Never unhide a configured or dependent section. A cached
			// row-local hidden bit is recoverable only when the original
			// section is explicitly available and unrestricted.
			const sectionMetadata = [...new Set([sectionDF, sectionControl?.df].filter(Boolean))];
			const sectionLocked = df => df && (flag(df.hidden_due_to_dependency) || df.depends_on ||
				flag(df.disabled) || flag(df.read_only_due_to_dependency));
			if (sectionLocked(sectionOriginal) || flag(sectionOriginal?.hidden) ||
				sectionMetadata.some(sectionLocked)) continue;
			const hiddenSection = sectionMetadata.filter(df => flag(df.hidden));
			if (hiddenSection.length && (!sectionOriginal || hiddenSection.includes(sectionOriginal))) continue;
			const stale = metadata.some(df => flag(df.hidden)) || staleControl(control, expected) ||
				section?.classList?.contains("empty-section") ||
				hiddenSection.length;
			if (!stale) continue;
			const previous = metadata.filter(df => df !== base && flag(df.hidden)).map(df => [df,df.hidden]);
			previous.forEach(([df]) => { df.hidden = 0; });
			if (control.get_status?.() !== expected) {
				previous.forEach(([df,value]) => { df.hidden = value; });
				continue;
			}
			hiddenSection.forEach(df => { df.hidden = 0; });
			if (hiddenSection.length) sectionControl?.refresh?.();
			control.refresh?.();
			form.layout.refresh_dependency?.();
			form.layout.refresh_sections?.();
		}
	}

	// form-refresh runs before field layout. Save and New can reuse the
	// same Form and Grid, so delayed work must also match the document.
	function bind(scheduleScan) {
		let generation = 0;
		const onRefresh = frm => {
			if (currentJournal(frm)) scheduleScan();
		};
		function settle(frm) {
			if (!currentJournal(frm)) return;
			const batch = ++generation;
			const { doc } = frm;
			const name = doc.name;
			scheduleScan();
			for (const delay of [120, 500]) window.setTimeout?.(() => {
				if (batch === generation && frm.doc === doc && doc.name === name) onRefresh(frm);
			}, delay);
		}

		const form = window.frappe?.ui?.form;
		for (const event of ["after_save", "refresh", "onload_post_render", "on_submit"]) {
			form?.on?.("Journal Entry", event, settle);
		}
		form?.on?.("Journal Entry", "accounts_on_form_rendered", onRefresh);
		for (const event of ["accounts_add", "account_currency"]) {
			form?.on?.("Journal Entry Account", event, onRefresh);
		}
		window.jQuery(document).on("form-refresh.saasJournalAmounts", (_event, frm) => onRefresh(frm));
		window.jQuery(document).on("grid-row-render.saasJournalAmounts", (_event, row) => {
			if (row?.grid && row.grid === window.cur_frm?.fields_dict?.accounts?.grid) onRefresh(window.cur_frm);
		});
	}

	theme.journalEntry = { bind, refresh: repairJournalEntryAmountColumns };
})();
