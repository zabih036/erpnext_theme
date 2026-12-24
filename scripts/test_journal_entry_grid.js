#!/usr/bin/env node
"use strict";
// Exercise the actual repair with separate header/row/control docfields,
// including inputs already built before an asynchronous grid refresh.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname,"../saas_theme/public/forms/journal_entry.js"),"utf8");
new vm.Script(source);
const refresh = source + "\nwindow.saas_theme.journalEntry.refresh();window.saas_theme.journalEntry.refresh();";
const amounts=["debit_in_account_currency","credit_in_account_currency"];
function simulate(opts={}) {
	const {doctype="Journal Entry",docstatus=0,reversal_of="",editable=true,inline=true,
		hiddenRow=amounts,hiddenField=amounts,hiddenColumn=amounts,visible=amounts,
		parentHidden=[],headerHidden=[],originalHidden=[],overrideHidden=[],dependency=[],readOnly=[],permission=true,nativeStatus="Write",
		staleStatus=false,existing=true}=opts;
	const calls=[], toggles=[];
	const meta=name=>({fieldname:name,fieldtype:"Currency",permlevel:0});
	const originals=amounts.map(n=>({...meta(n),hidden:Number(originalHidden.includes(n))}));
	const parents=amounts.map(meta);
	parents.forEach(df=>{df.hidden=Number(parentHidden.includes(df.fieldname));});
	const rows=amounts.map(n=>({...meta(n),hidden:Number(hiddenRow.includes(n)),depends_on:dependency.includes(n)?"eval:doc.test":undefined,read_only:Number(readOnly.includes(n))}));
	const columns=amounts.map(n=>{
		const field={df:{...meta(n),hidden:Number(hiddenField.includes(n))},disp_status:staleStatus?"None":"Write",
			get_status(){return this.df.hidden?"None":nativeStatus;},
			refresh(){calls.push(n);this.disp_status=this.get_status();}};
		return {df:{...meta(n),hidden:Number(hiddenColumn.includes(n))},field:existing?field:undefined};
	});
	const grid={is_editable:()=>editable,allow_on_grid_editing:()=>inline,display_status:"Write",
		docfields:parents,visible_columns:visible.map(n=>[{...meta(n),hidden:Number(headerHidden.includes(n))},100]),
		column_disp_overrides:Object.fromEntries(overrideHidden.map(n=>[n,1])),
		toggle_display(n,show){toggles.push(n);parents.find(df=>df.fieldname===n).hidden=Number(!show);rows.find(df=>df.fieldname===n).hidden=Number(!show);},
		grid_rows:[{doc:{name:"row"},docfields:rows,columns_list:columns}]};
	const frm={doctype,doc:{docstatus,reversal_of},get_perm:()=>permission,fields_dict:{accounts:{grid}}};
	vm.runInNewContext(refresh,{window:{cur_frm:frm,frappe:{meta:{docfield_map:{"Journal Entry Account":Object.fromEntries(originals.map(df=>[df.fieldname,df]))}},perm:{get_field_display_status:()=>nativeStatus}}}});
	return {calls,toggles,originalHidden:originals.map(x=>x.hidden),hidden:rows.map(x=>x.hidden),fieldHidden:columns.map(x=>x.field?.df.hidden),parentHidden:parents.map(x=>x.hidden)};
}
assert.deepEqual(simulate().calls,amounts,"refresh existing native fields exactly once");
assert.deepEqual(simulate().hidden,[0,0]);
assert.deepEqual(simulate().fieldHidden,[0,0]);
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:amounts}).calls,amounts,"repair cached input even when row metadata is healthy");
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:[],staleStatus:true}).calls,amounts,"refresh stale None status");
assert.deepEqual(simulate({existing:false}).hidden,[0,0],"fix metadata before native creation");
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:[]}).calls,[]);
for(const opts of [{doctype:"Purchase Invoice"},{docstatus:1},{docstatus:2},{reversal_of:"JV-1"},{editable:false},{inline:false},{visible:["account"]},{dependency:amounts},{readOnly:amounts},{permission:false},{nativeStatus:"Read"},{nativeStatus:"None"},{originalHidden:amounts},{overrideHidden:amounts}]){
	const result=simulate(opts);assert.deepEqual(result.calls,[],JSON.stringify(opts));assert.deepEqual(result.hidden,[1,1]);
}
assert.deepEqual(simulate({parentHidden:amounts,headerHidden:amounts}).calls,amounts,"repair parent and header stale copies");
assert.deepEqual(simulate({parentHidden:amounts,headerHidden:amounts}).toggles,amounts,"use previously proven native grid API");
assert.deepEqual(simulate({parentHidden:amounts,headerHidden:amounts}).parentHidden,[0,0]);
assert.deepEqual(simulate({parentHidden:amounts,headerHidden:amounts}).originalHidden,[0,0],"never mutate canonical metadata");
assert.deepEqual(simulate({originalHidden:[amounts[0]]}).calls,[amounts[1]],"respect explicit DocType hidden configuration");
console.log("Journal Entry amount grid: separate row/control metadata, refresh, idempotence, scope and native permissions passed.");


// Expanded row layout is independent of selected inline columns, and may
// be available even when inline editing is disabled. Recompute section
// visibility after the two native controls are restored.
function expandedFixture({inline=false,sectionHidden=0,baseSectionHidden=0,permission=true,baseAmountHidden=0}={}) {
    const calls=[], fields={};
    const meta=n=>({fieldname:n,fieldtype:"Currency",permlevel:0});
    const original=Object.fromEntries(amounts.map(n=>[n,{...meta(n),hidden:baseAmountHidden}]));
    original.sec_break1={fieldname:"sec_break1",fieldtype:"Section Break",hidden:baseSectionHidden};
    const rowDF=amounts.map(n=>({...meta(n),hidden:1}));
    const section={fieldname:"sec_break1",fieldtype:"Section Break",hidden:sectionHidden};
    for(const df of rowDF) fields[df.fieldname]={df:{...df},disp_status:"None",
        get_status(){return this.df.hidden?"None":"Write";},
        refresh(){calls.push(this.df.fieldname);this.disp_status=this.get_status();}};
    fields.sec_break1={df:{...section},refresh(){calls.push("section");}};
    let sectionRefresh=0,dependencies=0;
    const form={fields_dict:fields,layout:{refresh_dependency(){dependencies++;},refresh_sections(){sectionRefresh++;}}};
    const grid={is_editable:()=>true,allow_on_grid_editing:()=>inline,display_status:"Write",
        docfields:amounts.map(meta),visible_columns:[],column_disp_overrides:{debit_in_account_currency:1},
        grid_rows:[{doc:{name:"row",docstatus:0},docfields:[...rowDF,section],columns_list:[],grid_form:form}]};
    const frm={doctype:"Journal Entry",doc:{docstatus:0},get_perm:()=>permission,fields_dict:{accounts:{grid}}};
    vm.runInNewContext(refresh,{window:{cur_frm:frm,frappe:{meta:{docfield_map:{"Journal Entry Account":original}},perm:{get_field_display_status:()=>permission?"Write":"None"}}}});
    return {calls,sectionRefresh,dependencies,hidden:amounts.map(n=>fields[n].df.hidden),sectionHidden:fields.sec_break1.df.hidden};
}
assert.deepEqual(expandedFixture().hidden,[0,0]);
assert.equal(expandedFixture().sectionRefresh,2,"empty section recomputed after each restored field");
assert.deepEqual(expandedFixture({sectionHidden:1}).hidden,[0,0]);
assert.equal(expandedFixture({sectionHidden:1}).sectionHidden,0);
assert.deepEqual(expandedFixture({baseSectionHidden:1,sectionHidden:1}).hidden,[1,1]);
assert.deepEqual(expandedFixture({baseAmountHidden:1}).hidden,[1,1]);
assert.deepEqual(expandedFixture({permission:false}).hidden,[1,1]);
console.log("Expanded Journal Entry amount section and independent field visibility checks passed.");

// A submit reuses the edited row before a deferred grid render. The form
// can be read-only even for someone who could write the original draft.
function submitFixture({masked=[],denied=[],hidden=[],selected=amounts,overrides=[],expanded=false,readOnly=false}={}) {
	const handlers={}, rendered=[], visible=[], refreshed=[], retries=[];
	const meta=fieldname=>({fieldname,fieldtype:"Currency",permlevel:0});
	const original=Object.fromEntries(amounts.map(n=>[n,{...meta(n),hidden:Number(hidden.includes(n))}]));
	const doc={name:"row",docstatus:0,debit_in_account_currency:125,credit_in_account_currency:0};
	const fields={},columns={};
	for(const name of amounts){
		const field={df:meta(name),disp_status:"Write",
			get_status(){return this.df.hidden?"None":doc.docstatus===1?"Read":"Write";},
			refresh(){this.disp_status=this.get_status();}};
		const cell={style:{display:"none"}};
		columns[name]={df:meta(name),field,
			static_area:{0:cell,toggle(show){cell.style.display=show?"":"none";if(show)visible.push(name);}},
			field_area:{toggle(show){assert.equal(show,false,"must never reopen a draft input");}}};
		fields[name]={...field,df:meta(name),refresh(){this.disp_status=this.get_status();refreshed.push(name);}};
	}
	const row={doc,docfields:amounts.map(meta),columns,refresh_field(name){
		columns[name].field.refresh();rendered.push([name,doc[name]]);
	}};
	const grid={is_editable:()=>grid.display_status==="Write",display_status:"Write",
		allow_on_grid_editing:()=>false,docfields:amounts.map(meta),grid_rows:[row],
		visible_columns:selected.map(n=>[meta(n),100]),
		column_disp_overrides:Object.fromEntries(overrides.map(n=>[n,1])),
		toggle_display(){assert.fail("posted amounts must not enable grid editing");}};
	const frm={doctype:"Journal Entry",doc:{docstatus:0},fields_dict:{accounts:{grid}},
		get_perm:(level,access)=>level===0 && access==="read"};
	const window={cur_frm:frm,setTimeout:fn=>retries.push(fn),jQuery:()=>({on(name,fn){handlers[name]=fn;}}),frappe:{
		ui:{form:{on(dt,event,fn){assert.equal(dt,["account_currency","accounts_add"].includes(event)?"Journal Entry Account":"Journal Entry");handlers[event]=fn;}}},
		get_meta:()=>({masked_fields:masked}),meta:{docfield_map:{"Journal Entry Account":original}},
		perm:{get_field_display_status:df=>denied.includes(df.fieldname)?"None":"Read"}}};
	vm.runInNewContext(source,{window,document:{}});
	const journal=window.saas_theme.journalEntry;
	journal.bind(journal.refresh);
	frm.doc.docstatus=doc.docstatus=1;
	frm.read_only=1;
	handlers.on_submit(frm); // The submitted grid is not ready yet.
	assert.equal(rendered.length,0);
	grid.display_status="Read";
	if(expanded)row.grid_form={fields_dict:fields,layout:{}};
	for(const name of amounts) {
		columns[name].field.df.hidden=1;
		if(readOnly) {
			columns[name].field.df.read_only=1;
			fields[name].df.read_only=1;
		}
	}
	assert.equal(retries.length,2);
	retries.forEach(fn=>fn());
	if (!masked.length && !denied.length && !hidden.length && !overrides.length && selected.length) {
		assert.equal(rendered.length,2,"late submit settles even without another grid event");
	}
	handlers["form-refresh.saasJournalAmounts"](null,frm);
	handlers["grid-row-render.saasJournalAmounts"](null,{...row,grid});
	if(readOnly) {
		for(const name of amounts) {
			assert.equal(columns[name].field.df.read_only,1);
			assert.equal(fields[name].df.read_only,1);
		}
	}
	assert.deepEqual(doc,{name:"row",docstatus:1,debit_in_account_currency:125,credit_in_account_currency:0});
	assert.deepEqual(amounts.map(n=>original[n].hidden),amounts.map(n=>Number(hidden.includes(n))));
	return {rendered,visible,refreshed};
}
assert.deepEqual(submitFixture({expanded:true}),{
	rendered:[[amounts[0],125],[amounts[1],0]],visible:amounts,refreshed:amounts
},"reveal native, read-only posted values once without a reload");
assert.deepEqual(submitFixture({expanded:true,readOnly:true}),submitFixture({expanded:true}),
	"field-level read-only state allows formatted amounts to remain visible");
for(const opts of [{masked:amounts},{denied:amounts},{hidden:amounts},{overrides:amounts},{selected:[]}]){
	assert.deepEqual(submitFixture(opts).visible,[],JSON.stringify(opts));
}
assert.deepEqual(submitFixture({denied:[amounts[0]],expanded:true}).refreshed,[amounts[1]]);
console.log("Submitted Journal Entry amount visibility, native formatting and permission guards passed.");
