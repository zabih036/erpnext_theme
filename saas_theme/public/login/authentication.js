/*
 * SaaS Theme — Login transition and branding fixes
 *
 * - stop the custom loader immediately when credentials/validation fail
 * - preserve Frappe's validation messages
 * - skip Frappe's default splash screen after successful login
 * - replace Frappe login branding with the default Company's name/logo
 */
(function () {
	"use strict";

	if (window.__saas_theme_login_fix__) return;
	window.__saas_theme_login_fix__ = true;

	let patched = false;
	let tries = 0;
	let branding_promise = null;

	function loader_done() {
		try {
			window.saasThemeLoader?.done?.();
		} catch (e) {
			// Login feedback must never fail because the theme loader failed.
		}
	}

	function loader_start(text) {
		try {
			window.saasThemeLoader?.start?.({ blocking: true, text: text || "Signing in…" });
		} catch (e) {
			// Ignore loader failures and allow authentication to continue.
		}
	}

	async function get_login_branding() {
		if (branding_promise) return branding_promise;

		branding_promise = (async () => {
			try {
				if (window.frappe?.call) {
					const response = await frappe.call({
						method: "saas_theme.branding.get_company_branding",
						type: "GET",
					});
					return response?.message || {};
				}

				const response = await fetch(
					"/api/method/saas_theme.branding.get_company_branding",
					{ credentials: "same-origin", headers: { Accept: "application/json" } }
				);
				if (!response.ok) return {};
				const data = await response.json();
				return data?.message || {};
			} catch (e) {
				return {};
			}
		})();

		return branding_promise;
	}

	/* Keep company logos accessible even when a public Company image is
	   missing, moved or stored privately. The initial text/monogram is
	   server-rendered; the image is revealed only after an actual load. */
	function prepare_company_logo(image) {
		if (!(image instanceof HTMLImageElement)) return;
		const frame = image.closest(".st-login-logo-frame");
		if (!frame || image.dataset.stLogoObserved === "1") return;
		image.dataset.stLogoObserved = "1";

		const mark_loaded = () => frame.classList.toggle("has-logo", image.naturalWidth > 0);
		image.addEventListener("load", mark_loaded);
		const try_fallback = () => {
			frame.classList.remove("has-logo");
			image.dataset.stFailedLogo = image.getAttribute("src") || "";
			const fallback = String(image.dataset.fallbackSrc || "").trim();
			if (fallback && image.dataset.stFallbackTried !== "1" && fallback !== image.getAttribute("src")) {
				image.dataset.stFallbackTried = "1";
				image.src = fallback;
			}
		};
		image.addEventListener("error", try_fallback);
		// A cached error may fire before the login controller is evaluated.
		if (image.complete) image.naturalWidth > 0 ? mark_loaded() : try_fallback();
	}

	function prepare_login_logos() {
		document.querySelectorAll(".st-login-logo-frame img.app-logo").forEach(prepare_company_logo);
	}

	async function apply_login_branding() {
		prepare_login_logos();
		const branding = await get_login_branding();
		const company = String(branding?.company || "").trim();
		const logo = String(branding?.company_logo || "").trim();

		/* Do not overwrite recovery/signup flow headings: the company label
		   is separate from the native form title in the production template. */
		if (company) {
			document.querySelectorAll("[data-st-company-name], [data-st-panel-company], [data-st-footer-company]").forEach((el) => {
				el.textContent = company;
			});
			const first = company.codePointAt(0);
			if (first) document.querySelectorAll(".st-login-monogram").forEach((el) => {
				el.textContent = String.fromCodePoint(first).toUpperCase();
			});
		}

		/* Public Company logos win; a private file URL is not accessible to
		   Guest and must never be fetched or proxied on a login page. */
		if (logo && !logo.startsWith("/private/")) {
			document.querySelectorAll(".st-login-logo-frame").forEach((frame) => {
				let image = frame.querySelector("img.app-logo");
				if (!image) {
					image = new Image();
					image.className = "app-logo st-login-company-logo";
					frame.prepend(image);
				}
				prepare_company_logo(image);
				if (image.getAttribute("src") !== logo && image.dataset.stFailedLogo !== logo &&
					image.dataset.stFallbackTried !== "1") {
					image.closest(".st-login-logo-frame")?.classList.remove("has-logo");
					image.src = logo;
				}
				if (company) image.alt = company;
			});
		}

		/* Compatibility with old login templates that do not have the new
		   data-st-company-name branding element. */
		if (company && !document.querySelector("[data-st-company-name]")) {
			document.querySelectorAll(".page-card-head .app-logo").forEach((image) => {
				if (logo && image instanceof HTMLImageElement && !logo.startsWith("/private/")) {
					image.src = logo;
					image.alt = company;
				}
			});
			document.querySelectorAll(".for-login .page-card-head h4, .for-email-login .page-card-head h4").forEach((heading) => {
				heading.textContent = `Login to ${company}`;
			});
		}
	}

	function patch_login() {
		if (patched || !window.login || !window.frappe) return false;
		if (!login.login_handlers || typeof login.login_handlers[200] !== "function") return false;

		/* Any native login error path eventually calls hide_loading / set_invalid.
		   Mirror that state into the theme overlay. */
		if (typeof login.hide_loading === "function" && !login.hide_loading.__st_wrapped) {
			const original_hide_loading = login.hide_loading;
			const wrapped_hide_loading = function () {
				loader_done();
				return original_hide_loading.apply(this, arguments);
			};
			wrapped_hide_loading.__st_wrapped = true;
			login.hide_loading = wrapped_hide_loading;
		}

		if (typeof login.set_invalid === "function" && !login.set_invalid.__st_wrapped) {
			const original_set_invalid = login.set_invalid;
			const wrapped_set_invalid = function () {
				loader_done();
				return original_set_invalid.apply(this, arguments);
			};
			wrapped_set_invalid.__st_wrapped = true;
			login.set_invalid = wrapped_set_invalid;
		}

		/* Explicitly wrap common HTTP error handlers as a second safety net. */
		[401, 417, 429, 500].forEach((status) => {
			const handler = login.login_handlers[status];
			if (typeof handler !== "function" || handler.__st_wrapped) return;
			const wrapped = function () {
				loader_done();
				return handler.apply(this, arguments);
			};
			wrapped.__st_wrapped = true;
			login.login_handlers[status] = wrapped;
		});

		/* Frappe's stock 200 handler replaces the body with splash_screen.html before
		   redirecting. Handle only the successful-login branch ourselves so the
		   default ERPNext/Frappe splash logo never flashes. All other responses still
		   use Frappe's original handler. */
		const original_200 = login.login_handlers[200];
		if (!original_200.__st_wrapped) {
			const wrapped_200 = function (data) {
				if (data && data.message === "Logged In") {
					loader_start("Opening workspace…");

					let target = data.home_page || "/app";
					try {
						const redirect = frappe.utils.sanitise_redirect(
							frappe.utils.get_url_arg("redirect-to")
						);
						if (redirect) target = redirect;
					} catch (e) {
						// Fall back to the server-provided home page.
					}

					window.location.href = target;
					return;
				}

				const result = original_200.apply(this, arguments);
				// Password reset / signup / other non-redirect responses should not leave
				// our blocking overlay active.
				if (!data || data.message !== "Logged In") loader_done();
				return result;
			};
			wrapped_200.__st_wrapped = true;
			login.login_handlers[200] = wrapped_200;
		}

		patched = true;
		return true;
	}

	/* If validation stops submit before frappe.call (empty user/password), the route
	   loader may already have started from the button click. Stop it on the next tick. */
	document.addEventListener(
		"submit",
		(event) => {
			const form = event.target;
			if (!form?.matches?.("form.form-login, .for-login form")) return;
			setTimeout(() => {
				const user = String(document.querySelector("#login_email")?.value || "").trim();
				const password = String(document.querySelector("#login_password")?.value || "");
				if (!user || !password) loader_done();
			}, 0);
		},
		true
	);

	document.addEventListener("login_rendered", () => {
		patch_login();
		setTimeout(apply_login_branding, 0);
	}, { passive: true });

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", () => {
			patch_login();
			prepare_login_logos();
			apply_login_branding();
		}, { once: true });
	} else {
		patch_login();
		prepare_login_logos();
		apply_login_branding();
	}

	const timer = setInterval(() => {
		tries += 1;
		apply_login_branding();
		if (patch_login() || tries > 40) clearInterval(timer);
	}, 125);
})();
