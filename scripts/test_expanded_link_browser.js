#!/usr/bin/env node
"use strict";
// Real Chromium geometry and hit testing. Uses the installed system Chrome
// in CI and the same theme CSS/JS as Desk, with a minimal native Frappe DOM.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const css = require("./browser_assets");
const controller = read("saas_theme/public/overlays/link_suggestions.js");
const markup = `
<div class="form-page">
  <div class="frappe-control" data-fieldtype="Link" data-fieldname="supplier">
    <div class="awesomplete"><input id="supplier" data-fieldname="supplier" aria-controls="supplier-options"><ul id="supplier-options" role="listbox" hidden><li>Supplier</li></ul></div>
  </div>
  <div class="form-grid fixture-grid">
    <div class="grid-row grid-row-open">
      <div class="grid-static-col"><div class="awesomplete"><ul id="item-options" role="listbox" hidden><li id="item-option" role="option">Test Item</li></ul></div></div>
      <div class="form-in-grid st-v7-grid-editor" popover="manual">
        <div class="grid-form-heading">Editing Row #1</div>
        <div class="grid-form-body">
          <div class="form-area"><div class="form-layout"><div class="form-section"><div class="section-body"><div class="form-column">
            <div class="frappe-control" data-fieldtype="Link" data-fieldname="item_code">
              <label>Item</label><div class="control-input"><div class="link-field"><div class="awesomplete"><input id="item" data-fieldname="item_code" data-target="Item"></div></div></div>
            </div>
          </div></div></div></div></div>
        </div>
      </div>
    </div>
  </div>
</div>`;
async function test(browser, viewport, direction) {
	const page = await browser.newPage({viewport});
	try {
		await page.setContent('<!doctype html><html dir="' + direction + '"><head></head><body>' + markup + '</body></html>');
		await page.addStyleTag({content: css});
		await page.addStyleTag({content: `
			html, body {margin:0; height:100%; font:14px Arial;}
			.fixture-grid {transform:translateX(20px); overflow:hidden; width:24px; height:28px;}
			#item {display:block!important; width:min(540px,70vw)!important; height:42px!important;}
			#supplier {width:min(400px,70vw)!important; height:40px!important;}
			#item-option {min-height:36px!important; padding:8px!important; cursor:pointer;}
		`});
		await page.addScriptTag({content: controller});
		await page.evaluate(() => {
			const editor = document.querySelector(".form-in-grid");
			const item = document.querySelector("#item");
			const list = document.querySelector("#item-options");
			window.originalListParent = list.parentNode;
			item.closest(".frappe-control").fieldobj = {input:item, awesomplete:{ul:list}};
			editor.showPopover();
			item.focus();
			document.querySelector("#item-option").addEventListener("click", () => {
				item.value = "Test Item";
				list.hidden = true;
				item.dispatchEvent(new Event("awesomplete-close", {bubbles:true}));
			});
			// Simulate search_link results arriving after the editor is opened.
			setTimeout(() => { list.hidden = false; item.dispatchEvent(new Event("awesomplete-open", {bubbles:true})); }, 30);
		});
		await page.waitForFunction(() => document.querySelector("#item-options").matches(":popover-open"));
		const info = await page.evaluate(() => {
			const input = document.querySelector("#item");
			const list = document.querySelector("#item-options");
			const option = document.querySelector("#item-option");
			const a = input.getBoundingClientRect(), b = list.getBoundingClientRect(), c = option.getBoundingClientRect();
			return {body:list.parentNode===document.body, focused:document.activeElement===input,
				width:b.width, inputWidth:a.width, left:b.left, right:b.right, anchorLeft:a.left, anchorRight:a.right,
				top:b.top, bottom:b.bottom, inputTop:a.top, inputBottom:a.bottom,
				hit:option.contains(document.elementFromPoint(c.left+c.width/2,c.top+c.height/2))};
		});
		assert.ok(info.body && info.focused && info.hit, "native option must be clickable above editor: "+JSON.stringify(info));
		assert.ok(Math.abs(info.width-info.inputWidth)<2, "dropdown must match actual input width");
		assert.ok(info.left >= 0 && info.right <= viewport.width+1, "dropdown must remain inside viewport");
		assert.ok(Math.abs(info.left-info.anchorLeft)<2 || Math.abs(info.right-info.anchorRight)<2 ||
			info.left <= 11 || info.right >= viewport.width-11, "dropdown must be field-anchored or viewport-clamped");
		assert.ok(info.top >= info.inputBottom-1 || info.bottom <= info.inputTop+1, "dropdown must open below or above its field");
		// Late grid code can re-measure the original, narrow inline cell.
		// No second focus, window resize, or second search should be needed.
		await page.evaluate(() => {
			const menu=document.querySelector("#item-options");
			menu.style.width="18px";
			menu.style.minWidth="18px";
			menu.style.maxWidth="18px";
			menu.style.left="4px";
		});
		await page.waitForFunction(() => {
			const input=document.querySelector("#item").getBoundingClientRect();
			const menu=document.querySelector("#item-options").getBoundingClientRect();
			return Math.abs(input.width-menu.width)<2 && menu.left>=9;
		},null,{timeout:2500});
		await page.locator("#item-option").click();
		assert.equal(await page.locator("#item").inputValue(), "Test Item");
		assert.ok(await page.evaluate(() => {
			const list = document.querySelector("#item-options");
			return list.parentNode===window.originalListParent && !list.hasAttribute("popover") && list.hidden;
		}), "original UL must be restored after selection");
		await page.evaluate(() => {
			const editor = document.querySelector(".form-in-grid");
			editor.hidePopover();
			editor.classList.remove("st-v7-grid-editor");
			editor.closest(".grid-row").classList.remove("grid-row-open");
			const input=document.querySelector("#supplier"), list=document.querySelector("#supplier-options");
			input.focus(); list.hidden=false;
			input.dispatchEvent(new Event("awesomplete-open",{bubbles:true}));
		});
		await page.waitForFunction(() => document.querySelector("#supplier-options").parentNode===document.body);
		assert.ok(await page.evaluate(() => !document.querySelector("#supplier-options").hasAttribute("popover")), "normal Supplier popup stays on its previously working body layer");
	} finally { await page.close(); }
}
(async () => {
	const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || "/usr/bin/google-chrome", headless:true, args:["--no-sandbox","--disable-dev-shm-usage"]});
	try {
		await test(browser, {width:1280,height:800}, "ltr");
		await test(browser, {width:480,height:800}, "rtl");
		console.log("Chromium: expanded Link viewport geometry, option hit testing, selection, restore, RTL and Supplier isolation passed.");
	} finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
