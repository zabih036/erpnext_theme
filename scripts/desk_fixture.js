"use strict";

// A real HTTP origin keeps Chromium's cache enabled. Only the Frappe shell
// and the company response are fixtures. Load the actual generated hooks.
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { join } = require("node:path");
const { gzipSync } = require("node:zlib");

const prefix = "/assets/saas_theme/";
const hooks = JSON.parse(execFileSync("python3", [join(__dirname, "theme_assets.py"), "--desk-urls"]));

function shell() {
	window.__ = text => text;
	window.frappe = {
		boot: { setup_complete: true, sysdefaults: {}, workspace_sidebar_item: {} },
		app: {}, session: { user: "fixture" },
		provide(name) {
			let obj = window;
			for (const key of name.split(".")) obj = obj[key] ||= {};
		},
		get_route: () => ["Form", "Item", "TEST"],
		is_mobile: () => matchMedia("(max-width: 767px)").matches,
		after_ajax: callback => queueMicrotask(callback),
		utils: {
			icon: () => "", escape_html: text => text,
			debounce(callback, delay) {
				let timer;
				return () => {
					clearTimeout(timer);
					timer = setTimeout(callback, delay);
				};
			},
		},
		call({ method }) {
			return fetch("/api/method/" + method).then(response => response.json());
		},
	};
}

const column = name => `<div class="form-column"><form>
	<div class="frappe-control"><label>${name}</label><input class="form-control"></div>
	</form></div>`;
const html = `<!doctype html><html><head>
	<meta name="viewport" content="width=device-width,initial-scale=1">
	<title>Item</title><link rel="icon" href="data:,">
	${hooks.css.map(url => `<link rel="stylesheet" href="${url}">`).join("\n")}
	</head><body>
	<div class="navbar-brand"><img class="app-logo" alt=""></div>
	<main class="main-section"><div class="form-layout"><div class="form-page">
	<div class="form-section"><div class="section-body">
	${column("Item Code")}${column("Item Name")}
	</div></div></div></div></main>
	<script src="/jquery.js"></script><script>(${shell})();</script>
	${hooks.js.map(url => `<script src="${url}"></script>`).join("\n")}
	</body></html>`;

function createDeskServer() {
	const cache = new Map();
	return createServer((req, res) => {
		const { pathname } = new URL(req.url, "http://localhost");
		function send(type, body, headers = {}) {
			res.writeHead(200, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store", ...headers });
			res.end(body);
		}
		if (pathname === "/desk/item/TEST") return send("text/html", html);
		if (pathname === "/api/method/saas_theme.branding.get_company_branding") {
			return send("application/json", JSON.stringify({
				message: { company: "Fixture", company_logo: "/logo.svg" },
			}));
		}
		if (pathname === "/logo.svg") {
			return send("image/svg+xml", '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>');
		}
		const file = pathname.slice(prefix.length);
		const jquery = pathname === "/jquery.js";
		if (jquery || (pathname.startsWith(prefix) && /^(?:[a-z_]+\/)+[a-z_]+\.(?:css|js)$/.test(file))) {
			if (!cache.has(pathname)) {
				const path = jquery ? require.resolve("jquery") : join(__dirname, "../saas_theme/public", file);
				cache.set(pathname, gzipSync(readFileSync(path)));
			}
			return send(file.endsWith(".css") ? "text/css" : "text/javascript", cache.get(pathname), {
				"Content-Encoding": "gzip", "Cache-Control": "public, max-age=3600",
			});
		}
		res.writeHead(404).end();
	});
}

module.exports = { createDeskServer, hooks, prefix };
