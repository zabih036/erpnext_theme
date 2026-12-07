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
		parentHidden=[],dependency=[],readOnly=[],permission=true,nativeStatus="Write",
		staleStatus=false,existing=true}=opts;
	const calls=[];
	const meta=name=>({fieldname:name,fieldtype:"Currency",permlevel:0});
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
		docfields:parents,visible_columns:visible.map(n=>[meta(n),100]),
		grid_rows:[{doc:{name:"row"},docfields:rows,columns_list:columns}]};
	const frm={doctype,doc:{docstatus,reversal_of},get_perm:()=>permission,fields_dict:{accounts:{grid}}};
	vm.runInNewContext(source.slice(begin,end)+"\nrepairJournalEntryAmountColumns();repairJournalEntryAmountColumns();",{window:{cur_frm:frm}});
	return {calls,hidden:rows.map(x=>x.hidden),fieldHidden:columns.map(x=>x.field?.df.hidden),parentHidden:parents.map(x=>x.hidden)};
}
assert.deepEqual(simulate().calls,amounts,"refresh existing native fields exactly once");
assert.deepEqual(simulate().hidden,[0,0]);
assert.deepEqual(simulate().fieldHidden,[0,0]);
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:amounts}).calls,amounts,"repair cached input even when row metadata is healthy");
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:[],staleStatus:true}).calls,amounts,"refresh stale None status");
assert.deepEqual(simulate({existing:false}).hidden,[0,0],"fix metadata before native creation");
assert.deepEqual(simulate({hiddenRow:[],hiddenColumn:[],hiddenField:[]}).calls,[]);
for(const opts of [{doctype:"Purchase Invoice"},{docstatus:1},{docstatus:2},{reversal_of:"JV-1"},{editable:false},{inline:false},{visible:["account"]},{dependency:amounts},{readOnly:amounts},{permission:false},{nativeStatus:"Read"},{nativeStatus:"None"},{parentHidden:amounts}]){
	const result=simulate(opts);assert.deepEqual(result.calls,[],JSON.stringify(opts));assert.deepEqual(result.hidden,[1,1]);
}
assert.deepEqual(simulate({parentHidden:[amounts[0]]}).calls,[amounts[1]]);
assert.deepEqual(simulate({parentHidden:[amounts[0]]}).parentHidden,[1,0],"never change parent metadata");
console.log("Journal Entry amount grid: separate row/control metadata, refresh, idempotence, scope and native permissions passed.");
