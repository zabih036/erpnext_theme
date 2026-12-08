#!/usr/bin/env node
"use strict";
// Exercise the actual repair with separate header/row/control docfields,
// including inputs already built before an asynchronous grid refresh.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname,"../saas_theme/public/js/interaction_finish_v2.js"),"utf8");
new vm.Script(source);
const begin = source.indexOf("function repairJournalEntryAmountColumns() {");
const end = source.indexOf("\n\tfunction scan()",begin);
assert.ok(begin>=0 && end>begin);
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
	vm.runInNewContext(source.slice(begin,end)+"\nrepairJournalEntryAmountColumns();repairJournalEntryAmountColumns();",{window:{cur_frm:frm,frappe:{meta:{docfield_map:{"Journal Entry Account":Object.fromEntries(originals.map(df=>[df.fieldname,df]))}},perm:{get_field_display_status:()=>nativeStatus}}}});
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
    vm.runInNewContext(source.slice(begin,end)+"\nrepairJournalEntryAmountColumns();repairJournalEntryAmountColumns();",{window:{cur_frm:frm,frappe:{meta:{docfield_map:{"Journal Entry Account":original}},perm:{get_field_display_status:()=>permission?"Write":"None"}}}});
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
