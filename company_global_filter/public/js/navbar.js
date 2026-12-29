/* globals company_global_filter */

frappe.provide("company_global_filter.ui");

company_global_filter.ui.SidebarCompanySwitcher = class {
	constructor() {
		this.companies = [];
		this.active_company_logo = null;
		this._making = false; // guard against concurrent async calls
		this.inject_styles();
		this.init_observer();
	}

	get_initials(name) {
		return name
			.split(" ")
			.map((n) => n[0])
			.join("")
			.toUpperCase()
			.substring(0, 2);
	}

	inject_styles() {
		if ($("#company-switcher-styles").length) return;
		$("<style id='company-switcher-styles'>")
			.prop("type", "text/css")
			.html(
				`
				.company-switcher-list {
					margin: 4px 0;
					padding: 0 3px;
				}
				.company-switcher-list .switcher-btn {
					height: 30px !important;
					display: flex !important;
					align-items: center !important;
					padding: 0 8px !important;
					border-radius: 6px !important;
					background: transparent !important;
					border: none !important;
					width: 100% !important;
					transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
					font-size: 14px !important;
					color: var(--ink-gray-8) !important;
					text-decoration: none !important;
					cursor: pointer;
				}
				.company-switcher-list .switcher-btn:hover {
					background-color: var(--surface-gray-2) !important;
				}
				.company-switcher-list .switcher-btn:active {
					background-color: var(--surface-gray-3) !important;
				}

				.company-switcher-list .company-icon-container {
					width: 18px;
					height: 18px;
					display: flex;
					align-items: center;
					justify-content: center;
					margin-right: 12px;
					flex-shrink: 0;
				}
				.company-switcher-list .company-logo-img {
					max-width: 100%;
					max-height: 100%;
					border-radius: 2px;
					object-fit: contain;
				}
				.company-switcher-list .company-avatar {
					width: 18px;
					height: 18px;
					border-radius: 4px;
					background-color: var(--primary-color, #171717);
					color: #fff;
					font-size: 8px;
					font-weight: 600;
					display: flex;
					align-items: center;
					justify-content: center;
					text-transform: uppercase;
				}

				.company-switcher-list .switcher-text {
					flex: 1;
					font-weight: 420;
					line-height: 1.2;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}

				.company-switcher-list .switcher-icon {
					font-size: 10px;
					color: var(--ink-gray-5);
					margin-left: 8px;
				}

				/* Collapsed Sidebar Logic */
				.company-switcher-list.is-collapsed {
					padding: 0 !important;
					display: flex;
					justify-content: center;
				}
				.company-switcher-list.is-collapsed .switcher-btn {
					padding: 0 !important;
					justify-content: center !important;
					width: 30px !important;
				}
				.company-switcher-list.is-collapsed .company-icon-container {
					margin-right: 0 !important;
				}
				.company-switcher-list.is-collapsed .switcher-text,
				.company-switcher-list.is-collapsed .switcher-icon {
					display: none !important;
				}

				/* Dropdown — moved to <body> while open and fixed-positioned under the button, so the
				   sidebar (overflow hidden, transformed children since Frappe 16.53) cannot clip it */
				#sidebar-company-dropdown {
					position: fixed !important;
					width: 220px;
					max-width: calc(100vw - 16px);
					overflow-y: auto;
					border-radius: 10px;
					margin: 0;
					box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1) !important;
					z-index: 1060;
				}
			`
			)
			.appendTo("head");
	}

	init_observer() {
		const targetNode = document.body;
		const config = { childList: true, subtree: true };

		const callback = (mutationsList, observer) => {
			if (
				!$(".company-switcher-list").length &&
				$(".body-sidebar").length &&
				!this._making
			) {
				this.make();
			}
		};

		const observer = new MutationObserver(callback);
		observer.observe(targetNode, config);

		$(document).ready(() => this.make());

		// Collapse detection
		setInterval(() => {
			const $sidebar = $(".body-sidebar");
			const $switcher = $(".company-switcher-list");
			if ($sidebar.length && $switcher.length) {
				const width = $sidebar.outerWidth();
				if (width > 0 && width < 100) {
					$switcher.addClass("is-collapsed");
				} else {
					$switcher.removeClass("is-collapsed");
				}
			}
		}, 300);
	}

	async make() {
		// Prevent duplicate creation — async race condition guard
		if (this._making || $(".company-switcher-list").length) return;
		this._making = true;

		try {
			let $sidebar = $(".body-sidebar");
			if (!$sidebar.length) return;
			// A menu left open in <body> by a sidebar that was re-rendered
			$("body > #sidebar-company-dropdown").remove();

			let company = frappe.defaults.get_user_default("Company") || __("Select Company");

			// Fetch logo for active company
			if (company !== __("Select Company")) {
				try {
					const r = await frappe.db.get_value("Company", company, "company_logo");
					this.active_company_logo = r.message.company_logo;
				} catch (e) {
					console.log("Error fetching company logo", e);
				}
			}

			// Double-check after await — another call may have finished first
			if ($(".company-switcher-list").length) return;

			const icon_html = this.active_company_logo
				? `<img src="${this.active_company_logo}" class="company-logo-img">`
				: `<div class="company-avatar">${this.get_initials(company)}</div>`;

			this.$container = $(`
				<div class="company-switcher-list">
					<div class="dropdown">
						<button class="switcher-btn" data-toggle="dropdown" data-display="static" aria-haspopup="true" aria-expanded="false">
							<div class="company-icon-container">
								${icon_html}
							</div>
							<span class="switcher-text">${company}</span>
							<i class="fa fa-chevron-down switcher-icon"></i>
						</button>
						<div class="dropdown-menu shadow-lg border" id="sidebar-company-dropdown">
							<div class="px-3 py-2 border-bottom sticky-top bg-white">
								<input type="text" class="form-control form-control-sm" placeholder="${__(
									"Search Company..."
								)}" id="sidebar-company-search" autocomplete="off" style="border-radius: 6px;">
							</div>
							<div id="sidebar-company-options" class="py-1">
								<div class="text-muted small px-3 py-2 text-center small italic">${__("Loading...")}</div>
							</div>
						</div>
					</div>
				</div>
			`);

			let $header = $sidebar.find(".sidebar-header");
			if ($header.length) {
				this.$container.insertAfter($header);
			} else {
				$sidebar.prepend(this.$container);
			}

			this.bind_events();
			this.load_companies();
		} finally {
			this._making = false;
		}
	}

	bind_events() {
		this.$dropdown = this.$container.find("#sidebar-company-dropdown");
		const $dropdown_parent = this.$container.find(".dropdown");

		// Open under the trigger button, inside the window, outside the sidebar
		this.$container.on("show.bs.dropdown", () => {
			const btn = this.$container.find(".switcher-btn")[0];
			if (!btn) return;
			const rect = btn.getBoundingClientRect();
			const top = rect.bottom + 4;
			const width = Math.min(220, window.innerWidth - 16);
			this.$dropdown.appendTo(document.body).css({
				top: top,
				left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
				maxHeight: Math.max(160, window.innerHeight - top - 8),
			});
		});

		this.$container.on("shown.bs.dropdown", () => {
			this.$dropdown.find("#sidebar-company-search").focus();
		});

		this.$container.on("hidden.bs.dropdown", () => {
			this.$dropdown.appendTo($dropdown_parent);
		});

		this.$dropdown.find("#sidebar-company-search").on("input", (e) => {
			let val = $(e.currentTarget).val().toLowerCase();
			this.render_list(val);
		});

		this.$dropdown.find("#sidebar-company-search").on("click", (e) => {
			e.stopPropagation();
		});
	}

	load_companies() {
		frappe.call({
			method: "company_global_filter.hook_functions.global_company_filter.get_company_list",
			callback: (r) => {
				this.companies = r.message || [];
				this.render_list();
			},
		});
	}

	render_list(filter = "") {
		let $options = this.$dropdown.find("#sidebar-company-options");
		if (!$options.length) return;

		$options.empty();

		let filtered = this.companies.filter((c) => c.toLowerCase().includes(filter));

		if (!filtered.length) {
			$options.append(
				`<div class="text-muted small px-3 py-2 text-center italic">${__(
					"No matching companies"
				)}</div>`
			);
			return;
		}

		filtered.forEach((name) => {
			let is_current = name === frappe.defaults.get_user_default("Company");
			let $btn = $(`
				<button class="btn-reset dropdown-item py-2 px-3 ellipsis d-flex align-items-center ${
					is_current ? "active" : ""
				}" style="font-size: 13px; border-radius: 4px; margin: 2px 8px; width: calc(100% - 16px);">
					<span class="ellipsis">${name}</span>
					${is_current ? '<i class="fa fa-check ml-auto text-primary" style="font-size: 10px;"></i>' : ""}
				</button>
			`);
			$btn.on("click", () => {
				this.set_company(name);
			});
			$options.append($btn);
		});
	}

	set_company(company) {
		frappe.dom.freeze(__("Changing Company..."));
		frappe.call({
			method: "frappe.core.doctype.session_default_settings.session_default_settings.set_session_default_values",
			args: {
				default_values: { company: company },
			},
			callback: function (r) {
				if (r.message == "success") {
					frappe.show_alert({
						message: __("Company set to {0}", [company]),
						indicator: "green",
					});
					reload_on_company(company);
				} else {
					frappe.dom.unfreeze();
				}
			},
		});
	}
};

// Reload on the new company. A report or a list keeps its filters in the address bar
// (?company=...), and a plain reload would reopen it on the company switched away from, so that
// filter is moved to the new company first. An open document the new company cannot see would
// reload as a blank page, so its list opens instead.
async function reload_on_company(company) {
	const list = await list_if_form_hidden();
	if (list) {
		window.location.replace(list);
		return;
	}
	const url = new URL(window.location.href);
	let moved = false;
	for (const key of ["company", "custom_company"]) {
		if (url.searchParams.has(key)) {
			url.searchParams.set(key, company);
			moved = true;
		}
	}
	if (moved) {
		window.location.replace(url.toString());
	} else {
		location.reload();
	}
}

// The list's address when a saved document is open and the company just set hides it. The count
// goes through the same company filter as opening the document (allowed companies, blank company,
// ignored DocTypes), so a document the new company still sees reloads as before.
async function list_if_form_hidden() {
	const [view, doctype, name] = frappe.get_route() || [];
	if (view !== "Form" || !doctype || !name) return null;
	if (locals[doctype]?.[name]?.__islocal) return null;
	// A Single (a settings page or a tool) is one record with no table to count in, and no company
	// hides it: it reloads as it is.
	if (frappe.get_meta(doctype)?.issingle) return null;
	try {
		const count = await frappe.db.count(doctype, { filters: { name } });
		return count ? null : `/app/${frappe.router.slug(doctype)}`;
	} catch (e) {
		return null;
	}
}

new company_global_filter.ui.SidebarCompanySwitcher();
