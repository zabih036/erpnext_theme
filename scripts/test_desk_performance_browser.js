#!/usr/bin/env node
"use strict";

// Measure complete theme startup without a live site. Assert on requests
// and cache behavior only. Hosted runners have variable wall-clock speed.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { chromium, devices } = require("playwright");
const { createDeskServer, hooks, prefix } = require("./desk_fixture");

const profiles = {
	desktop: { options: { viewport: { width: 1440, height: 900 } }, cpu: 1, latency: 20, down: 20000, up: 5000 },
	mobile: { options: devices["Pixel 7"], cpu: 4, latency: 120, down: 4000, up: 1000 },
};

async function measure(context, url, profile, warm) {
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", error => errors.push(error.stack));
	page.on("response", response => {
		if (!response.ok()) errors.push(response.status() + " " + response.url());
	});
	try {
		const cdp = await context.newCDPSession(page);
		await cdp.send("Network.enable");
		await cdp.send("Network.emulateNetworkConditions", {
			offline: false, latency: profile.latency,
			downloadThroughput: profile.down * 125, uploadThroughput: profile.up * 125,
		});
		await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
		await cdp.send("Performance.enable");
		await page.addInitScript(() => {
			window.longTasks = 0;
			new PerformanceObserver(list => {
				for (const task of list.getEntries()) window.longTasks += task.duration;
			}).observe({ type: "longtask", buffered: true });
			// Mark the first frame with a visible aligned field. Exclude Playwright polling.
			document.addEventListener("DOMContentLoaded", () => {
				requestAnimationFrame(() => {
					const field = document.querySelector(".st-field-rows input");
					if (field?.getClientRects().length) performance.mark("form-started");
				});
			});
		});
		await page.goto(url, { waitUntil: "load" });
		// Include the theme's delayed 500 ms interaction scan.
		await page.waitForTimeout(750);
		assert.deepEqual(errors, []);
		const data = await page.evaluate(prefix => {
			const resources = performance.getEntriesByType("resource");
			const theme = resources.filter(r => new URL(r.name).pathname.startsWith(prefix));
			const scripts = theme.filter(r => new URL(r.name).pathname.endsWith(".js"));
			const sum = key => scripts.reduce((total, r) => total + r[key], 0);
			const nav = performance.getEntriesByType("navigation")[0];
			return {
				paths: scripts.map(r => new URL(r.name).pathname),
				fallback: theme.filter(r => r.name.includes("/grids/inline_link.")).length,
				branding: resources.filter(r => r.name.endsWith("/saas_theme.branding.get_company_branding")).length,
				readyMs: performance.getEntriesByName("form-started")[0]?.startTime,
				ttfbMs: nav.responseStart - nav.requestStart,
				longTaskMs: window.longTasks,
				jsResources: scripts.length,
				jsNetwork: scripts.filter(r => r.transferSize > 0).length,
				jsTransferBytes: sum("transferSize"), jsDecodedBytes: sum("decodedBodySize"),
			};
		}, prefix);
		const { metrics } = await cdp.send("Performance.getMetrics");
		data.scriptMs = metrics.find(m => m.name === "ScriptDuration").value * 1000;
		assert.ok(data.readyMs > 0, "Form alignment did not run");
		assert.equal(await page.locator(".app-logo").getAttribute("src"), "/logo.svg");
		assert.equal(await page.title(), "Item · Fixture");
		await page.evaluate(() => { document.title = "Test Item"; });
		await page.waitForFunction(() => document.title === "Test Item · Fixture", null, { timeout: 3000 });
		assert.equal(await page.locator('link[rel="icon"]').evaluate(icon => new URL(icon.href).pathname), "/logo.svg");
		assert.equal(new Set(data.paths).size, data.jsResources, "Duplicate theme script");
		for (const src of hooks.js) assert.ok(data.paths.includes(src.split("?")[0]), src);
		assert.equal(data.branding, 1, "Header and tab should share the company response");
		assert.equal(data.fallback, 0, "Current editor must skip the legacy Link files");
		assert.equal(data.jsResources, hooks.js.length + 5);
		assert.equal(data.jsNetwork, warm ? 0 : data.jsResources, "Unexpected HTTP cache behavior");
		assert.ok(data.jsDecodedBytes > 0);
		delete data.paths;
		return data;
	} finally {
		await page.close();
	}
}

function summarize(samples) {
	return Object.fromEntries(Object.keys(samples[0]).map(key => {
		const values = samples.map(row => Math.round(row[key])).sort((a, b) => a - b);
		const median = values[(values.length - 1) / 2];
		return [key, values[0] === values.at(-1) ? median : `${median} [${values[0]}–${values.at(-1)}]`];
	}));
}

async function main() {
	assert.ok(hooks.js.some(src => src.includes("/dist/theme/late_assets.js")), "Build the theme first");
	const runs = Number(process.env.DESK_RUNS || 3);
	assert.ok([1, 3, 5, 7, 9].includes(runs));
	const server = createDeskServer().listen(0, "127.0.0.1");
	await once(server, "listening");
	const url = `http://127.0.0.1:${server.address().port}/desk/item/TEST`;
	let browser;
	try {
		browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
		console.log("Desk fixture", browser.version(), runs, "pairs per profile, median [min–max]");
		for (const [name, profile] of Object.entries(profiles)) {
			const cold = [], warm = [];
			for (let i = 0; i < runs; i++) {
				const context = await browser.newContext({ ...profile.options, serviceWorkers: "block" });
				try {
					cold.push(await measure(context, url, profile, false));
					warm.push(await measure(context, url, profile, true));
				} finally {
					await context.close();
				}
			}
			console.log("Desk fixture", name, "cold", JSON.stringify(summarize(cold)));
			console.log("Desk fixture", name, "warm", JSON.stringify(summarize(warm)));
		}
	} finally {
		await browser?.close();
		server.close();
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
