#!/usr/bin/env node
"use strict";
// Real browser layout and click regression, with a modeled Air Datepicker
// host and native Frappe field lifecycle. Uses the actual theme cascade and
// controller functions, not a running ERPNext site.
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path");
const {chromium}=require("playwright");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const hooks=read("saas_theme/hooks.py");
const assets=[...hooks.split("app_include_css = [")[1].split("]")[0].matchAll(/\/assets\/saas_theme\/css\/([^"?]+\.css)/g)].map(m=>m[1]);
const late=["desk_stability.css","child_table_ui.css","control_search_report.css","search_report_refinements.css","ui_consolidation_v7.css"];
const css=[...assets,...late].map(n=>read("saas_theme/public/css/"+n)).join("\n");
const controller=read("saas_theme/public/js/interaction_finish_v2.js");
const begin=controller.indexOf("let modalDateInput = null;");
const end=controller.indexOf("\n\tfunction scan()",begin);
assert.ok(begin>=0&&end>begin);
assert.ok(controller.includes("syncModalDatePickerLayer();"));
assert.ok(controller.includes('event.target?.matches?.(DATE_INPUT)'));
const functions=controller.slice(begin,end);
const dateField=(id,type)=>'<div class="frappe-control" data-fieldtype="'+type+'"><input class="form-control input-with-feedback" id="'+id+'" value="07-12-2026"></div>';
async function check(browser,direction,width){
 const page=await browser.newPage({viewport:{width,height:800}});
 try{
  await page.setContent('<!doctype html><html dir="'+direction+'"><body><div class="form-page"><div class="form-layout">'+dateField("normal","Date")+'<div class="frappe-control" data-fieldtype="Data"><input id="text" class="form-control" value="Text"></div></div></div><div class="modal show" id="dialog"><div class="modal-body">'+dateField("date","Date")+dateField("datetime","Datetime")+'</div></div><div id="datepickers-container"><div class="datepicker" id="picker"><button id="day">12</button></div><div class="datepicker" id="other-picker"></div></div><div id="freeze"></div><div id="journal"><div class="form-grid"><div class="grid-body"><div class="grid-row editable-row"><div class="grid-static-col" data-fieldtype="Currency"><div class="frappe-control hide-control"><input id="debit" class="form-control" value="100"></div></div><div class="grid-static-col" data-fieldtype="Currency"><div class="frappe-control hide-control"><input id="credit" class="form-control" value="0"></div></div></div></div></div></div></body></html>');
  await page.addStyleTag({content:css});
  await page.addStyleTag({content:`
   body{margin:0;font:14px Arial;}
   #dialog.modal.show{display:block;position:fixed;inset:80px 20px auto;height:330px;background:white;z-index:20000;}
   #dialog .modal-body{padding:20px;}
   #datepickers-container{position:absolute;top:0;left:0;z-index:100;}
   #picker{position:absolute;top:220px;left:45px;width:230px;height:100px;background:#fff;}
   #picker:not(.active),#other-picker{display:none;}
   #day{display:block;width:70px;height:40px;}
   #freeze{display:none!important;}
   .hide-control{display:none!important;}
   #journal{position:absolute;top:450px;left:10px;width:90%;}
  `});
  await page.addScriptTag({content: functions+`\nwindow.testTheme={openDate(input){modalDateInput=input;syncModalDatePickerLayer();},syncDate:syncModalDatePickerLayer,repair:repairJournalEntryAmountColumns};`});
  await page.evaluate(()=>{
    const input=document.querySelector("#date"),picker=document.querySelector("#picker");
    window.jQuery=el=>({data:key=>key==="datepicker"&&el===input?{$datepicker:[picker]}:null});
    input.addEventListener("focus",()=>{picker.classList.add("active");window.testTheme.openDate(input);});
    document.querySelector("#day").addEventListener("click",()=>{input.value="12-12-2026";picker.classList.remove("active");window.testTheme.syncDate();});
  });
  const pads=await page.evaluate(()=>Object.fromEntries(["normal","date","datetime"].map(id=>{const s=getComputedStyle(document.getElementById(id));return [id,[parseFloat(s.paddingLeft),parseFloat(s.paddingRight),s.backgroundImage]]})));
  for(const [id,p] of Object.entries(pads))assert.deepEqual(p,[10,10,"none"],id+" must have no invisible calendar gutter");
  await page.locator("#date").focus();
  assert.ok(await page.evaluate(()=>{const p=document.querySelector("#day"),r=p.getBoundingClientRect();return p===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);}),"modal calendar must receive pointer hits above modal");
  await page.locator("#day").click();
  assert.equal(await page.locator("#date").inputValue(),"12-12-2026");
  assert.equal(await page.locator("#picker").isVisible(),false);
  assert.equal(await page.locator("#datepickers-container.st-modal-datepicker-layer").count(),0);
  // Reopen then close the dialog: no stale elevated datepicker host.
  await page.locator("#datetime").focus();await page.locator("#date").focus();
  await page.evaluate(()=>{document.querySelector("#dialog").classList.remove("show");document.querySelector("#dialog").style.display="none";window.testTheme.syncDate();});
  assert.equal(await page.locator("#datepickers-container.st-modal-datepicker-layer").count(),0);
  await page.evaluate(()=>{
    const fields=["debit_in_account_currency","credit_in_account_currency"];
    const meta=n=>({fieldname:n,fieldtype:"Currency",permlevel:0});
    const columns=fields.map((n,i)=>{
      const input=document.querySelector(i?"#credit":"#debit");
      const field={df:{...meta(n),hidden:1},disp_status:"None",get_status(){return this.df.hidden?"None":"Write";},refresh(){this.disp_status=this.get_status();input.parentElement.classList.toggle("hide-control",this.disp_status==="None");}};
      return {df:{...meta(n),hidden:0},field};
    });
    const grid={is_editable:()=>true,allow_on_grid_editing:()=>true,display_status:"Write",docfields:fields.map(meta),visible_columns:fields.map(n=>[meta(n),100]),grid_rows:[{doc:{name:"row"},columns_list:columns,docfields:fields.map(meta)}]};
    window.cur_frm={doctype:"Journal Entry",doc:{docstatus:0},get_perm:()=>true,fields_dict:{accounts:{grid}}};
    window.frappe={meta:{docfield_map:{"Journal Entry Account":Object.fromEntries(fields.map(n=>[n,meta(n)]))}},perm:{get_field_display_status:()=>"Write"}};
    grid.toggle_display=(n,show)=>{grid.docfields.find(df=>df.fieldname===n).hidden=Number(!show);grid.grid_rows[0].docfields.find(df=>df.fieldname===n).hidden=Number(!show);};
    window.testTheme.repair();
  });
  assert.ok(await page.locator("#debit").isVisible());
  assert.ok(await page.locator("#credit").isVisible());
  assert.equal(await page.locator("#debit").inputValue(),"100");
  await page.locator("#credit").fill("100");
  assert.equal(await page.locator("#credit").inputValue(),"100");
  console.log("Date spacing, modal calendar click/cleanup, and Journal Entry visible inputs:",direction,width);
 }finally{await page.close();}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await check(browser,"ltr",1100);await check(browser,"rtl",480);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
