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
			documents.push(request.request().url());
			return request.fulfill({ contentType: "text/html", body: `<!doctype html>
				<html dir="${dir}"><body>
				<div class="sidebar-header">Company</div>
				<div class="page-head"><div class="page-title">Journal Entry</div></div>
				<div class="desktop-wrapper"></div>
				</body></html>` });
		});
		await page.goto("https://desk.test" + prefix + "/journal-entry/TEST");
		await page.addScriptTag({ path: require.resolve("jquery") });
		await page.evaluate(prefix => {
			window.__ = text => text;
			const route = ["Form", "Journal Entry", "TEST"];
			window.test = { visits: [], calls: 0, mounts: 0, catalog: 0, allowed: true };
			function show(home) {
				test.route = home ? [""] : route;
				$(".page-head").toggle(!home);
				if (home) {
					// Native DesktopPage creates a new wrapper on each real visit.
					$(".desktop-wrapper").html('<div class="desktop-container"><div class="icons-container"></div></div>');
					$(document).trigger("desktop_screen", { desktop: {} });
				}
				$(document).trigger("page-change");
			}
			test.route = route;
			window.frappe = {
				provide(path) {
					let obj = window;
					for (const name of path.split(".")) obj = obj[name] ||= {};
				},
				boot: { module_sidebars: { Buying: { name: "Buying", items: [{ type: "Link" }] } } },
				get_route: () => test.route,
				set_route(path) {
					test.visits.push(path);
					history.pushState(null, "", path);
					show(true);
				},
				call: async ({ method }) => {
					if (method.endsWith("get_home_sidebar_catalog")) {
						test.catalog++;
						return { message: { allowed: test.allowed ? ["Buying"] : [] } };
					}
					if (method === "frappe.client.get_list") return { message: [{ name: "Buying" }] };
					if (method.endsWith("get_dashboard_overview")) test.calls++;
					return { message: {} };
				},
			};
			$(document).on("saas_home_mounted", () => test.mounts++);
			addEventListener("popstate", () => show(location.pathname === prefix));
		}, prefix);
		for (const name of ["workspaces/desktop", "home/overview", "home/analytics",
			"navigation/home_button", "home/quick_access"]) {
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
		await page.evaluate(() => { test.allowed = false; });
		await page.locator(".sidebar-header").press("Space");
		await page.waitForFunction(() => test.catalog === 2);
		assert.equal(await page.locator(".st-hub-quick-card").count(), 0);
		assert.equal(await page.locator(".st-home-dashboard").count(), 1);
		await page.goBack();
		await page.waitForSelector(".page-head");
		await page.locator(".sidebar-header").click();
		await page.waitForFunction(() => test.calls === 3);
		assert.deepEqual(await page.evaluate(() => test.visits), [prefix, prefix, prefix]);
		assert.equal(documents.length, 1, "Home must not request another document");
		assert.deepEqual(errors, []);
		console.log("Same-document Home, history, role recheck and single dashboard mount passed", prefix, dir);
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
