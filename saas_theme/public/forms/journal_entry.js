(function () {
	"use strict";
	const theme = (window.saas_theme ||= {});
	if (theme.journalEntry) return;

	/* Journal Entry account amounts: use the same native grid.toggle_display
	   path that restores the stale per-document metadata in Frappe v16.
	   The original doctype metadata is the authorization boundary, NOT a
	   potentially stale grid fields_map or cached visible_columns df.
	   Never alter the original metadata, calculated company-currency
	   fields, explicit column overrides, read-only or restricted rows. */
	function repairJournalEntryAmountColumns() {
		const frm = window.cur_frm;
		if (frm?.doctype !== "Journal Entry" || Number(frm.doc?.docstatus) !== 0 ||
			frm.doc?.reversal_of || Number(frm.read_only)) return;
		const grid = frm.fields_dict?.accounts?.grid;
		if (!grid?.is_editable?.() ||
			grid.display_status === "Read" || grid.display_status === "None" ||
			!Array.isArray(grid.visible_columns) || !Array.isArray(grid.grid_rows)) return;

		const frappe = window.frappe;
		const original = frappe?.meta?.docfield_map?.["Journal Entry Account"];
		const flag = value => value === true || Number(value) === 1;
		const locked = df => !df || flag(df.read_only) || flag(df.read_only_due_to_dependency) ||
			flag(df.hidden_due_to_dependency) || flag(df.disabled) || df.depends_on ||
			df.read_only_depends_on || flag(df.is_virtual) || df.get_status ||
			df.fieldtype !== "Currency";
		if (!original || typeof frm.get_perm !== "function") return;
		const masked = frappe.get_meta?.("Journal Entry Account")?.masked_fields || [];
		for (const name of ["debit_in_account_currency", "credit_in_account_currency"]) {
			const base = original[name];
			if (locked(base) || flag(base.hidden) || masked.includes(name) ||
				!frm.get_perm(base.permlevel || 0, "write")) continue;
			// The expanded GridRowForm owns all child fields, not only the
			// selected inline columns. Repair its actual field and section
			// before evaluating the inline-column gate below.
			repairExpandedJournalAmount(frm, grid, name, base, locked, flag);
			if (!grid.allow_on_grid_editing?.() || flag(grid.column_disp_overrides?.[name])) continue;
			const header = grid.visible_columns.find(([df]) => df?.fieldname === name)?.[0];
			// Honor the user's selected inline columns; do not add columns.
			if (!header || locked(header)) continue;
			const parent = grid.docfields?.find(df => df.fieldname === name);
			const mapped = grid.fields_map?.[name] || parent;
			if (!parent || locked(parent) || locked(mapped)) continue;
			const gridMeta = [...new Set([header, parent, mapped,
				grid.user_defined_columns?.find(df => df.fieldname === name)].filter(Boolean))];
			if (gridMeta.some(df => locked(df) || (df === base && flag(df.hidden)))) continue;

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
				// Evaluate the native permission function using a copy with only
				// the stale hidden bit removed. Do not mutate permission metadata.
				const permitted = df => frm.get_perm(df.permlevel || 0, "write") &&
					(typeof frappe.perm?.get_field_display_status !== "function" ||
						frappe.perm.get_field_display_status({...df, hidden:0}, row.doc, frm.perm) === "Write");
				if (!metadata.every(permitted)) { allSafe = false; continue; }
				const stale = metadata.some(df => flag(df.hidden)) ||
					field?.disp_status === "None" || expanded?.disp_status === "None";
				candidates.push({row, column, field, expanded, metadata, stale});
			}
			const gridStale = gridMeta.some(df => flag(df.hidden));
			if (!candidates.some(item => item.stale) && !gridStale) continue;
			// The native API repairs the parent document's metadata AND the
			// row copies (including newly created rows). Only use it when
			// every affected row is safe and it cannot mutate original meta.
			if (allSafe && rows.length && gridMeta.every(df => df !== base) &&
				candidates.every(item => item.metadata.every(df => df !== base)) &&
				typeof grid.toggle_display === "function") {
				grid.toggle_display(name, true);
				gridMeta.forEach(df => { df.hidden = 0; });
			}
			for (const item of candidates) {
				if (!item.stale && !gridStale) continue;
				const previous = item.metadata.filter(df => df !== base && flag(df.hidden)).map(df => [df, df.hidden]);
				previous.forEach(([df]) => { df.hidden = 0; });
				const controls = [...new Set([item.field, item.expanded].filter(Boolean))];
				if (controls.some(control => typeof control.get_status === "function" && control.get_status() !== "Write")) {
					previous.forEach(([df, value]) => { df.hidden = value; });
					continue;
				}
				for (const control of controls) {
					control.refresh?.();
					if (control === item.field && control.$input) control.$input.addClass?.("input-sm");
				}
				if (item.expanded) item.row.grid_form?.layout?.refresh_sections?.();
				// Restore native inline/static area visibility, not CSS-forced
				// display. The framework still owns edit mode and input values.
				const active = frappe.ui?.form?.editable_row === item.row || item.row.row?.hasClass?.("editable-row");
				if (item.column && active) {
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

	/* A Frappe expanded GridRowForm refreshes fields AND their section
	   visibility. A section previously marked empty-section stays hidden
	   if only field.refresh() is called. Use its native layout refresh.
	   Do not unhide configured hidden fields, structural dependencies,
	   masked fields or read-only records. Never modify document values. */
	function repairExpandedJournalAmount(frm, grid, name, base, locked, flag) {
		const frappe = window.frappe;
		for (const row of grid.grid_rows) {
			const form = row?.grid_form;
			const control = form?.fields_dict?.[name];
			if (!row?.doc || !control || !form.layout) continue;
			const rowDF = row.docfields?.find(df => df.fieldname === name);
			const metadata = [...new Set([rowDF, control.df].filter(Boolean))];
			if (!rowDF || metadata.some(df => locked(df) || !frm.get_perm(df.permlevel || 0, "write"))) continue;
			if (metadata.some(df => typeof frappe.perm?.get_field_display_status === "function" &&
				frappe.perm.get_field_display_status({...df, hidden:0}, row.doc, frm.perm) !== "Write")) continue;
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
			const stale = metadata.some(df => flag(df.hidden)) || control.disp_status === "None" ||
				control.$wrapper?.hasClass?.("hide-control") || section?.classList?.contains("empty-section") ||
				hiddenSection.length;
			if (!stale) continue;
			const previous = metadata.filter(df => df !== base && flag(df.hidden)).map(df => [df,df.hidden]);
			previous.forEach(([df]) => { df.hidden = 0; });
			if (typeof control.get_status === "function" && control.get_status() !== "Write") {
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

	// Native grid-row-render also fires after deferred grid refreshes.
	function bind(scheduleScan) {
		window.jQuery(document).on("grid-row-render.saasJournalAmounts", (_event, row) => {
			if (row?.grid === window.cur_frm?.fields_dict?.accounts?.grid &&
				window.cur_frm?.doctype === "Journal Entry") scheduleScan();
		});
	}

	theme.journalEntry = { bind, refresh: repairJournalEntryAmountColumns };
})();
