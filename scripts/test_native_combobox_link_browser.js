#!/usr/bin/env node
"use strict";
// Chromium regression for the current Frappe Combobox Link DOM contract:
// trigger owns the input, the panel owns the list and native close removes
// the panel. Exercise the real theme controllers/CSS with a modeled host.
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path");
const {chromium}=require("playwright");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const css = require("./browser_assets");
const controller=read("saas_theme/public/overlays/link_suggestions.js");
const external=read("saas_theme/public/grids/external_link.js");
const field=`<div class="form-column"><div class="frappe-control" data-fieldtype="Link" data-fieldname="supplier"><label>Supplier</label><div class="control-input"><div class="es-combobox" role="combobox" aria-expanded="false"><span hidden>prefix</span><input id="value" class="es-combobox__value input-with-feedback" value="Original"><span class="es-combobox__actions"><button class="es-button" id="clear" type="button">×</button><a class="es-button btn-open" id="open" href="#record">→</a></span><span class="es-combobox__chevron" hidden>⌄</span></div></div></div></div>`;
async function check(browser,mode,direction,width){
 const page=await browser.newPage({viewport:{width,height:760}});
 try{
  const content=mode==="modal"?'<div class="modal show"><div class="modal-dialog"><div class="modal-content"><div class="modal-body">'+field+'</div></div></div></div>':mode==="grid"?'<div class="form-page"><div class="form-grid"><div class="grid-row grid-row-open"><div class="form-in-grid st-v7-grid-editor" popover="manual"><div class="grid-form-heading">Editing Row</div><div class="grid-form-body"><div class="form-layout">'+field+'</div></div></div></div></div></div>':'<div class="form-page"><div class="form-layout">'+field+'</div></div>';
  await page.setContent('<!doctype html><html dir="'+direction+'"><body><button id="outside">Outside</button>'+content+'</body></html>');
  await page.addStyleTag({content:css});
  // Minimal native Espresso/Bootstrap geometry; the real theme cascade
  // above still determines the trigger's input border, width and padding.
  await page.addStyleTag({content:`
    body{margin:0;font:14px Arial;}.form-column{width:min(440px,75vw)}
    .modal.show{display:block;position:fixed;inset:80px 20px 40px;z-index:20000;background:#fff;}
    .es-combobox__panel{position:fixed;background:white;box-sizing:border-box;z-index:1000;}
    .es-combobox__list{overflow:auto;max-height:150px;}
    .es-combobox__panel .es-menu__item{display:block;width:100%;text-align:start;}
    .es-combobox__actions .es-button{cursor:pointer;}
    .es-combobox__actions{display:flex;gap:3px}
    [hidden]{display:none}
  `});
  await page.addScriptTag({content:controller});
  await page.addScriptTag({content:external});
  await page.evaluate(mode=>{
    if(mode==="grid")document.querySelector(".form-in-grid").showPopover();
    const trigger=document.querySelector(".es-combobox"), input=document.querySelector("#value"), field=input.closest(".frappe-control");
    const cb={panel:null,list_el:null}; window.cb=cb;
    // Frappe's compatibility shim exposes a DIV, not a classic UL.
    field.fieldobj={input,combobox:cb,awesomplete:{get ul(){return cb.list_el;}}};
    function close(){
      const p=cb.panel;if(!p)return;
      cb.panel=null;
      trigger.setAttribute("aria-expanded","false");trigger.removeAttribute("aria-controls");trigger.removeAttribute("data-state");
      input.focus({preventScroll:true});p.setAttribute("data-state","closed");
      setTimeout(()=>p.remove(),180);
    }
    function open(){
      if(cb.panel)return;
      const p=document.createElement("div");p.id="combo-panel";p.className="es-menu es-combobox__panel";p.setAttribute("role","listbox");
      p.innerHTML='<input class="es-combobox__input" placeholder="Search" role="searchbox"><div class="es-combobox__list"><button class="es-menu__item" role="option">Chosen</button><button class="es-menu__item" role="option">Another</button></div>';
      const r=trigger.getBoundingClientRect();Object.assign(p.style,{left:r.left+"px",top:(r.bottom+4)+"px",width:r.width+"px"});
      // Reproduce a pre-promotion measurement from a narrow, offset child cell.
      if(mode!=="form")Object.assign(p.style,{left:"3px",width:"18px",maxWidth:"18px",transform:"translateX(-12px)"});
      cb.panel=p;cb.list_el=p.querySelector(".es-combobox__list");
      document.body.appendChild(p);trigger.setAttribute("aria-expanded","true");trigger.setAttribute("aria-controls",p.id);trigger.setAttribute("data-state","open");
      p.setAttribute("data-state","open");
      p.querySelector(".es-menu__item").addEventListener("click",()=>{input.value="Chosen";close();});
      p.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
      p.querySelector("input").focus();
    }
    trigger.addEventListener("click",e=>{if(!e.target.closest(".es-combobox__actions"))open();});
    document.addEventListener("pointerdown",e=>{if(cb.panel&&!cb.panel.contains(e.target)&&!trigger.contains(e.target))close();},true);
    document.querySelector("#clear").addEventListener("click",()=>{input.value="";});
    window.openCombo=open;
  },mode);
  const geometry=await page.evaluate(()=>{
    const t=document.querySelector(".es-combobox"),i=document.querySelector("#value"),r=t.getBoundingClientRect(),v=i.getBoundingClientRect(),s=getComputedStyle(i);
    return {outer:r.width,inner:v.width,innerBorder:parseFloat(s.borderLeftWidth),shadow:s.boxShadow,outerBorder:parseFloat(getComputedStyle(t).borderLeftWidth),padding:s.padding};
  });
  assert.ok(geometry.outerBorder>0&&geometry.innerBorder===0&&geometry.shadow==="none","only outer trigger should have a field border/shadow: "+JSON.stringify(geometry));
  assert.ok(geometry.inner>geometry.outer-28,"hidden actions must not leave side gutters: "+JSON.stringify(geometry));
  await page.locator("#value").click();
  await page.waitForFunction(()=>document.querySelector("#combo-panel")?.classList.contains("st-native-link-panel"));
  // Exercise the old failure: focus returns to the native value before
  // the closed panel's exit-animation removal. The shim list must never move.
  assert.ok(await page.evaluate(()=>window.cb.list_el.parentNode===window.cb.panel));
  if(mode==="grid")assert.ok(await page.evaluate(()=>window.cb.panel.matches(":popover-open")));
  if(mode!=="form"){
    const measure=()=>page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const a=document.querySelector(".es-combobox").getBoundingClientRect(), b=window.cb.panel.getBoundingClientRect();
      return {input:a.toJSON(),menu:b.toJSON(),focused:window.cb.panel.contains(document.activeElement)};
    });
    const verify=async()=>{
      const {input:a,menu:b,focused}=await measure();
      const info=JSON.stringify({mode,direction,a,b});
      assert.ok(focused,"native panel search keeps focus "+info);
      assert.ok(Math.abs(a.width-b.width)<2 && Math.abs(a.left-b.left)<2,"full field width and alignment "+info);
      assert.ok(Math.abs(b.top-a.bottom-5)<2 || Math.abs(a.top-b.bottom-5)<2,"vertical anchor "+info);
      assert.ok(b.left>=0 && b.right<=width && b.bottom<=760,"visible options "+info);
    };
    await verify();
    await page.evaluate(()=>{
      const host=document.querySelector(".form-column");
      host.style.setProperty("width","min(310px,56vw)","important");
      host.style.transform="translateY(38px)";
      Object.assign(window.cb.panel.style,{width:"18px",left:"1px",top:"3px"});
      host.dispatchEvent(new Event("scroll"));
    });
    await verify();
  }
  const hit=await page.evaluate(()=>{const el=document.querySelector("#combo-panel .es-menu__item"),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
  assert.ok(hit,"option must be above the host and clickable");
  await page.locator("#combo-panel .es-menu__item").first().click();
  assert.equal(await page.locator("#value").inputValue(),"Chosen");
  await page.waitForFunction(()=>!document.querySelector("#combo-panel"));
  assert.equal(await page.locator(".es-combobox__list").count(),0,"no detached stale options after selection");
  assert.equal(await page.evaluate(()=>window.saas_theme.overlay_link_diagnostics().open_portals),0);
  await page.locator("#value").click();
  await page.waitForFunction(()=>!!document.querySelector("#combo-panel.st-native-link-panel"));
  await page.locator("#combo-panel input").press("Escape");
  await page.waitForFunction(()=>!document.querySelector("#combo-panel"));
  await page.locator("#value").hover();
  assert.ok(await page.locator("#clear").isVisible(),"clear action remains available");
  assert.ok(await page.locator("#open").isVisible(),"open action remains available");
  await page.locator("#clear").click();
  assert.equal(await page.locator("#value").inputValue(),"");
  console.log("Native Combobox Link lifecycle and single field:",mode,direction,width);
 }finally{await page.close();}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await check(browser,"form","ltr",1100);await check(browser,"modal","ltr",900);await check(browser,"grid","ltr",1440);await check(browser,"grid","rtl",480);}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
