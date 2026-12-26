"use strict";

const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

async function check(browser, prefix, dir, width) {
	const page = await browser.newPage({ viewport: { width, height: 800 } });
	const errors = [], documents = [];
	page.on("pageerror", e => errors.push(e.message));
	page.setDefaultTimeout(4500);
	try {
		await page.route("https://desk.test/**", request => {
			if (request.request().resourceType() === "document") documents.push(request.request().url());
			return request.fulfill({ contentType: "text/html", body: `<!doctype html>
				<html dir="${dir}"><body>
				<div class="sidebar-header">Company</div>
				<div class="page-head"><div class="page-title">Journal Entry</div></div>
				<div id="page-desktop" style="display:none"><div class="page-body"></div></div>
				</body></html>` });
		});
		await page.goto("https://desk.test" + prefix + "/journal-entry/TEST");
		await page.addScriptTag({ path: require.resolve("jquery") });
		await page.addStyleTag({ path: join(__dirname, "../saas_theme/public/home/overview.css") });
		await page.evaluate(prefix => {
			window.__ = text => text;
			const route = ["Form", "Journal Entry", "TEST"];
			window.test = { visits: [], calls: 0, mounts: 0, catalog: 0, builds: 0, allowed: true };
			// v16 Container.change_to announces page-change before Page's show
			// handler calls on_page_show. DesktopPage.update empties the body.
			const page = document.querySelector("#page-desktop");
			page.desktop_page = {
				page: { body: $(page).find(".page-body"), page_head: $("<div>") },
				update() {
					test.builds++;
					this.page.body.empty().append('<div class="desktop-wrapper"><div class="desktop-navbar"></div>' +
						'<div class="desktop-container"><div class="icons-container"><button>Native App</button></div></div></div>');
					this.wrapper = this.page.body.find(".desktop-container");
					$(document).trigger("desktop_screen", { desktop: this });
				},
			};
			page.on_page_show = () => page.desktop_page.update();
			$(page).on("show", () => page.on_page_show(page));
			function show(home) {
				test.route = home ? [""] : route;
				$(".page-head").toggle(!home);
				$(page).toggle(home);
				if (!home) $(page).trigger("hide");
				$(document).trigger("page-change", home ? page : $(".page-head")[0]);
				if (home) $(page).trigger("show");
			}
			test.route = route;
			window.frappe = {
				provide(path) {
					let obj = window;
					for (const name of path.split(".")) obj = obj[name] ||= {};
				},
				pages: { desktop: page },
				session: { user: "test@example.com" },
				boot: { home_page: "desktop", module_sidebars: { Buying: { name: "Buying", items: [{ type: "Link" }] } } },
				get_route: () => test.route,
				set_route(path) {
					test.visits.push(path);
					history.pushState(null, "", path);
					show(true);
				},
				call: async ({ method }) => {
					if (method.endsWith("get_home_sidebar_catalog")) {
						test.catalog++;
						const allowed = test.allowed;
						if (test.delay) await new Promise(resolve => { test.resumeCatalog = resolve; });
						return { message: { allowed: allowed ? ["Buying"] : [] } };
					}
					if (method === "frappe.client.get_list") return { message: [{ name: "Buying" }] };
					if (method.endsWith("get_dashboard_overview")) {
						const value = ++test.calls;
						const allowed = test.allowed;
						if (test.delay) await new Promise(resolve => { test.resume = resolve; });
						return { message: allowed ? { kpis: { customers: { value } } } : {} };
					}
					if (method.endsWith("get_recent_activity")) {
						const allowed = test.allowed;
						if (test.delay) await new Promise(resolve => { test.resumeActivity = resolve; });
						if (!allowed) throw Error("Permission denied");
						return { message: { items: [{ reference_name: "INV-1", reference_doctype: "Sales Invoice" }] } };
					}
					return { message: {} };
				},
			};
			$(document).on("saas_home_mounted", () => test.mounts++);
			addEventListener("popstate", () => show(location.pathname === prefix));
		}, prefix);
		for (const name of ["workspaces/desktop", "home/overview", "home/analytics",
			"core/route_loader", "navigation/home_button", "home/quick_access"]) {
			await page.addScriptTag({ path: join(__dirname, "../saas_theme/public", name + ".js") });
		}
		await page.evaluate(() => {
			saas_theme.professional_ui.get_workspaces = () => [{ name: "Buying", title: "Buying", route: "/desk/buying" }];
		});
		await page.locator(".st-page-home-button").click();
		await page.waitForSelector(".st-home-dashboard .st-quick-access-edit");
		assert.equal(await page.locator(".st-workspace-home").count(), 0);
		await page.evaluate(() => {
			test.home = document.querySelector(".st-home-dashboard");
			test.nodes = [".desktop-navbar", ".st-home-dashboard", ".st-hub-clock-card", ".st-dashboard-v5",
				".st-dash-kpi", ".st-hub-quick-card", ".st-quick-access-edit", ".st-dash-activity-card"]
				.map(selector => document.querySelector(selector));
			$(document).trigger("desktop_screen", { desktop: {} }).trigger("page-change");
		});
		await page.locator(".sidebar-header").press("Enter");
		await page.waitForTimeout(360);
		assert.deepEqual(await page.evaluate(() => [
			test.visits, test.mounts, test.calls, test.catalog, test.home === document.querySelector(".st-home-dashboard"),
		]), [[prefix], 1, 1, 1, true], "repeated notifications must not replace Home");
		await page.goBack();
		await page.waitForSelector(".page-head");
		assert.equal(await page.evaluate(() => document.body.classList.contains("st-home-sidebar-ui-active")), false);
		await page.waitForSelector("#st-route-loader.is-visible", { state: "detached" });
		await page.locator(".sidebar-header").click();
		await page.waitForFunction(() => test.calls === 2);
		assert.equal(await page.evaluate(() => test.builds), 1, "returning Home must skip DesktopPage's destructive rebuild");
		assert.equal(await page.evaluate(() => test.nodes.every(node => node?.isConnected)), true,
			"sidebar return keeps original desktop, Home, controls, cards and clock");
		assert.equal(await page.locator('[data-kpi-value="customers"]').textContent(), "2");
		assert.equal(await page.locator("#st-route-loader.is-visible").count(), 0);
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.evaluate(() => { test.delay = true; });
		await page.locator(".st-page-home-button").click();
		await page.waitForFunction(() => !!test.resume && !!test.resumeCatalog && !!test.resumeActivity);
		assert.equal(await page.evaluate(() => test.nodes.every(node => node?.isConnected)), true,
			"page icon reuses Home even while new data is pending");
		assert.equal(await page.locator('[data-kpi-value="customers"]').isVisible(), false, "old figures stay private");
		assert.equal(await page.locator('[data-kpi-value="customers"]').textContent(), "");
		assert.equal(await page.locator(".st-activity-item").count(), 0);
		assert.equal(await page.locator(".st-hub-quick-card").isVisible(), false);
		assert.equal(await page.locator("#st-route-loader.is-visible").count(), 0);
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.evaluate(() => { test.delay = false; test.allowed = false; });
		await page.locator(".sidebar-header").press("Space");
		await page.waitForFunction(() => test.catalog === 4);
		await page.evaluate(() => { test.resume(); test.resumeCatalog(); test.resumeActivity(); });
		assert.equal(await page.locator(".st-hub-quick-card").count(), 0);
		assert.equal(await page.locator('[data-dashboard-kpi="customers"]').isVisible(), false,
			"a late response from an earlier visit must not restore access");
		assert.equal(await page.locator(".st-activity-item").count(), 0);
		assert.equal(await page.locator(".st-home-dashboard").count(), 1);
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.evaluate(() => { test.allowed = true; });
		await page.goForward();
		await page.waitForSelector(".st-activity-item");
		await page.waitForSelector(".st-hub-quick-card");
		assert.deepEqual(await page.evaluate(() => [test.visits, test.calls, test.builds, test.home.isConnected]),
			[[prefix, prefix, prefix, prefix], 5, 1, true]);
		await page.evaluate(() => frappe.pages.desktop.desktop_page.update());
		await page.waitForSelector(".st-home-dashboard .st-quick-access-edit");
		assert.deepEqual(await page.evaluate(() => [test.builds, test.home.isConnected]), [2, false],
			"explicit native update still rebuilds");
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.evaluate(() => {
			test.secondHome = document.querySelector(".st-home-dashboard");
			frappe.session.user = "different@example.com";
		});
		await page.locator(".st-page-home-button").click();
		await page.waitForSelector(".st-home-dashboard .st-quick-access-edit");
		assert.deepEqual(await page.evaluate(() => [test.builds, test.secondHome.isConnected]), [3, false],
			"a different user gets a fresh desktop");
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.evaluate(() => { frappe.boot.desktop_page = "Desktop Icons"; });
		await page.locator(".st-page-home-button").click();
		await page.waitForSelector(".icons-container");
		assert.equal(await page.evaluate(() => test.builds), 4, "Desktop Icons remains native");
		assert.equal(await page.locator(".st-home-dashboard").count(), 0);
		assert.equal(documents.length, 1, "Home must not request another document");
		assert.deepEqual(errors, []);
		console.log("Persistent Home via icon, sidebar and history, role changes and native rebuild passed", prefix, dir);
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
	try {
		await check(browser, "/desk", "ltr", 1366);
		await check(browser, "/app", "rtl", 390);
	} finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
