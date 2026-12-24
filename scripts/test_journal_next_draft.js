"use strict";

// Desk reuses a Form and the Accounts grid across saved and new documents.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../saas_theme/public/forms/journal_entry.js"), "utf8");
const names = ["debit_in_account_currency", "credit_in_account_currency"];
const child = "Journal Entry Account";
const df = fieldname => ({ fieldname, fieldtype: "Currency", in_list_view: 1, hidden: 0, permlevel: 0 });
const original = Object.fromEntries(names.map(name => [name, Object.freeze(df(name))]));
const events = {}, timers = [];
const grid = {
	display_status: "Write", doctype: child, is_editable: () => true, allow_on_grid_editing: () => true,
	reset_grid() {
		this.resets++;
		this.visible_columns = this.docfields.filter(f => !f.hidden).map(f => [f, 120]);
	},
};
const frm = { doctype: "Journal Entry", get_perm: () => true, fields_dict: { accounts: { grid } } };
let route, scans = 0;
const window = {
	cur_frm: frm, jQuery: () => ({ on(name, fn) { events[name] = fn; } }),
	setTimeout(fn) { timers.push(fn); },
	frappe: {
		get_route: () => route, get_meta: () => ({}), get_user_settings: () => ({}),
		meta: { docfield_map: { [child]: original } },
		perm: { get_field_display_status: f => f.hidden || f.hidden_due_to_dependency ? "None" : "Write" },
		ui: { form: { on(dt, event, fn) { events[event] = fn; } } },
	},
};
function open(name, fresh = true) {
	route = ["Form", "Journal Entry", name];
	const row = { doc: { name: name + "-1", parent: name, docstatus: 0 }, columns: {}, docfields: names.map(df) };
	frm.doc = { name, docstatus: 0, __islocal: fresh, accounts: [row.doc] };
	frm.docname = grid.last_docname = name;
	grid.docfields = names.map(df);
	grid.grid_rows = [row];
	grid.visible_columns = [[{ fieldname: "account" }, 240]];
	grid.user_defined_columns = [];
	grid.resets = 0;
	grid.column_disp_overrides = {};
	return row;
}
vm.runInNewContext(source, { window, document: {} });
const journal = window.saas_theme.journalEntry;
journal.bind(() => { scans++; journal.refresh(); });
open("JV-1", false);
assert.equal(typeof events.after_save, "function");
events.after_save(frm);
const lateSave = timers.splice(0);
const row = open("new-journal-entry-2");
const before = scans;
lateSave.forEach(run => run());
assert.equal(scans, before, "an old callback cannot act on the new document");
events["form-refresh.saasJournalAmounts"](null, frm);
events.onload_post_render(frm);
assert.equal(grid.resets, 1);
assert.deepEqual(grid.visible_columns.map(([f]) => f.fieldname), names);
grid.visible_columns = [];
journal.refresh();
assert.equal(grid.resets, 1, "no loop if native layout omits the column again");
grid.visible_columns = names.map(n => [df(n), 100]);
const refreshed = [];
const area = hidden => ({ 0: { style: { display: hidden ? "none" : "" } },
	toggle(show) { this[0].style.display = show ? "" : "none"; } });
for (const name of names) {
	row.columns[name] = {
		df: df(name), static_area: area(true), field_area: area(true),
		field: { df: df(name), disp_status: "Read", get_status: () => "Write",
			refresh() { refreshed.push(name); this.disp_status = "Write"; } },
	};
}
row.row = { hasClass: cls => cls === "editable-row" };
events.accounts_add(frm, child, row.doc.name);
assert.deepEqual(refreshed, names);
for (const name of names) assert.equal(row.columns[name].field_area[0].style.display, "");
// A late native paint can hide just the field area without changing control status.
row.columns[names[0]].field_area.toggle(false);
events["grid-row-render.saasJournalAmounts"](null, { grid });
assert.equal(row.columns[names[0]].field_area[0].style.display, "");
assert.deepEqual(refreshed, names, "area-only repairs must preserve the current input");
assert.deepEqual(row.doc, { name: "new-journal-entry-2-1", parent: frm.doc.name, docstatus: 0 });
route = ["desktop"];
const afterLeave = scans;
timers.splice(0).forEach(run => run());
assert.equal(scans, afterLeave, "Desk may retain cur_frm on another route");

for (const [key, change] of Object.entries({
	selection: () => { grid.user_defined_columns = [df("account")]; },
	settings: () => { window.frappe.get_user_settings = () => ({ [child]: [{ fieldname: "account" }] }); },
	override: () => { grid.column_disp_overrides = Object.fromEntries(names.map(n => [n, 1])); },
	dependency: r => r.docfields.forEach(f => { f.hidden_due_to_dependency = 1; }),
	readonly: () => { frm.read_only = 1; },
	masked: () => { window.frappe.get_meta = () => ({ masked_fields: names }); },
	active: r => { window.frappe.ui.form.editable_row = r; },
	reversal: () => { frm.doc.reversal_of = "JV-1"; },
})) {
	const next = open(key);
	change(next);
	journal.refresh();
	assert.equal(grid.resets, 0, key);
	frm.read_only = 0;
	window.frappe.get_meta = window.frappe.get_user_settings = () => ({});
	window.frappe.ui.form.editable_row = null;
}
console.log("Saved to new Journal Entry, native column setup, stale edit state and route guards passed.");
