#!/usr/bin/env node
"use strict";
// Use Frappe's Home and Desk header structures with their native controls,
// and the theme styles in production order, including the late stylesheets.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const css = require("./browser_assets");

const drawer = '<button class="st-mobile-navigation-toggle" aria-label="Open navigation menu">☰</button>';
const home = `
<div class="desktop-wrapper">
  <header class="desktop-navbar navbar-container">
    ${drawer}
    <div class="navbar-home"><img id="brand-logo" class="st-company-logo" width="100" height="26" alt="Logo"></div>
    <p class="desktop-navbar-title">Desktop</p>
    <div class="flex st-desktop-top-actions">
      <button class="desktop-cloud-settings hidden">C</button>
      <div class="search-widget-wrapper st-home-search-relocated"><button class="search-widget-button">
        <span class="search-widget-icon"><svg></svg>Search</span><span class="search-widget-shortcut">Ctrl K</span>
      </button></div>
      <div class="desktop-notifications">
        <button class="st-home-language-button"><span class="st-home-language-icon">G</span><span class="st-home-language-code">PS</span></button>
        <button class="desktop-notification-icon">N</button>
      </div>
      <button class="desktop-avatar">A</button>
    </div>
  </header>
  <div class="desktop-container st-home-dashboard-active">
    <div class="st-home-dashboard st-dashboard-redesign-v5 st-dashboard-redesign-v6 st-dashboard-redesign-v7">
      <header class="st-hub-welcome"><div class="st-dash-welcome-group">
        <button class="st-home-sidebar-toggle"><span class="st-home-sidebar-toggle-bars"><i></i><i></i><i></i></span></button>
        <div class="st-dash-title"><h1>Welcome</h1><p>Good evening · Here is your business overview for today.</p></div>
      </div></header>
      <div class="st-hub-clock-card st-hub-clock-strip">
        <div class="st-hub-clock-top"><span class="st-hub-clock-weekday">Tuesday</span><span class="st-hub-live-dot">Live</span></div>
        <div class="st-hub-clock-time">06:23 PM</div><div class="st-hub-clock-date">December 15, 2026</div>
        <div class="st-hub-clock-zone">Asia/Kabul</div>
      </div>
    </div>
  </div>
</div>`;

function desk(form) {
	return `<div class="page-container">
	  <div class="page-head flex"><div class="container"><div class="row flex-nowrap page-head-content st-inline-search-active">
	    ${drawer}
	    <div class="page-title">
	      <button class="st-page-home-button">H</button><button class="page-back-button">‹</button>
	      <div class="flex title-area ellipsis">
	        <nav class="navbar-breadcrumbs">${form ? "Journal Entry / ACC-JV-2026-00045" : "Purchase Invoice List"}</nav>
	        ${form ? '<span class="page-indicator-pill">Draft</span>' : ""}
	      </div>
	    </div>
	    <div class="standard-items-section flex">
	      <div class="page-actions flex">
	        <div class="custom-actions hide"><button class="btn">Hidden</button></div>
	        <div class="standard-actions flex">
	          <button class="icon-btn">…</button><button class="btn secondary-action">Tools</button>
	          <div class="primary-action-group"><button class="btn primary-action">${form ? "Submit" : "Add Invoice"}</button></div>
	        </div>
	      </div>
	      <div class="st-page-utility-actions">
	        <button id="small-search-button" class="st-top-action st-top-search">S</button>
	        <button class="st-top-notification-button st-top-action">N</button><button class="st-top-profile-button">A</button>
	      </div>
	    </div>
	  </div></div></div>
	  <div class="page-body"><div class="${form ? "form-page" : "list-view-container"}">Content</div></div>
	</div>`;
}

async function check(page, markup, width, dir) {
	await page.setViewportSize({ width, height: 820 });
	await page.setContent(`<!DOCTYPE html><html dir="${dir}" data-theme="${dir === "rtl" ? "dark" : "light"}">
		<style>
			*{box-sizing:border-box} body{margin:0;font:14px Arial}
			.flex,.row,.desktop-navbar{display:flex;align-items:center}
			.flex-nowrap{flex-wrap:nowrap!important}.hidden,.hide{display:none!important}
			.desktop-navbar-title{position:absolute;left:50%;transform:translateX(-50%)}
			.page-head,.page-head-content{height:52px}.row{margin:0 -15px}
			button{min-height:30px}.page-back-button{flex:none}.page-head-content{padding:8px 0}.page-title{gap:5px;padding:0 15px}
		</style><body>${markup}</body></html>`);
	await page.addStyleTag({content:css});
	const inspect = async () => {
		const issues = await page.evaluate(() => {
			const issues = [], boxes = [];
			const visible = el => el && el.getClientRects().length;
			const selector = "button, #brand-logo, .navbar-breadcrumbs, .page-indicator-pill, .st-hub-clock-time, .st-hub-clock-date, .st-hub-live-dot, .st-hub-clock-weekday, .st-dash-title";
			for (const el of document.querySelectorAll(selector)) {
				if (!visible(el)) continue;
				const r = el.getBoundingClientRect();
				if (el.matches(".standard-actions button, .st-page-utility-actions button") &&
					(r.width < 39 || r.height < 39)) issues.push(["small target",el.className,r.width,r.height]);
				if (r.width < 1 || r.left < -1 || r.right > innerWidth + 1) issues.push(["outside",el.className,r]);
				for (const [other,b] of boxes) {
					if (Math.min(b.right,r.right)-Math.max(b.left,r.left)>1 && Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1)
						issues.push(["overlap",el.className,other.className,r,b]);
				}
				boxes.push([el,r]);
			}
			if (visible(document.querySelector(".desktop-navbar-title, .custom-actions.hide"))) issues.push("unexpected title or hidden actions");
			if (visible(document.querySelector(".desktop-cloud-settings.hidden"))) issues.push("hidden cloud button");
			const title = document.querySelector(".navbar-breadcrumbs");
			if (title && title.getBoundingClientRect().width < 85) issues.push(["unreadable title",title.getBoundingClientRect()]);
			const body = document.querySelector(".page-body");
			if (body && boxes.some(([,r])=>r.bottom>body.getBoundingClientRect().top+1)) issues.push("header covers content");
			return issues;
		});
		assert.deepEqual(issues,[],JSON.stringify({dir,width,issues}));
	};
	await inspect();
	if (markup === home) {
		await page.locator(".desktop-cloud-settings").evaluate(el=>el.classList.remove("hidden"));
		await inspect();
		assert.equal(await page.locator(".desktop-navbar button:visible").count(),6);
	} else {
		assert.equal(await page.locator(".page-head button:visible").count(),9);
	}
}

(async () => {
	const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || "/usr/bin/google-chrome",
		headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
	try {
		const page=await browser.newPage();
		const errors=[];
		for (const width of [280,320,390,680,767]) {
			for (const direction of ["ltr","rtl"]) {
				for (const markup of [home,desk(true),desk(false)]) {
					try { await check(page,markup,width,direction); }
					catch (error) { errors.push([width, direction, error.message]); }
				}
			}
		}
		if (errors.length) throw new Error(JSON.stringify(errors));
		await page.setViewportSize({width:1280,height:820});
		assert.ok(await page.locator(".st-mobile-navigation-toggle").isHidden());
		console.log("Home actions, clock, List and Form headers passed in light/LTR and dark/RTL.");
	} finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
