#!/usr/bin/env python3
"""Permission, totals and audit-log regression checks for the Home dashboard.

Uses a minimal Frappe stub and imports the actual endpoint. No database or
Frappe bench required; CI also compiles the Python and JS source.
"""
from __future__ import annotations

from datetime import date
import importlib.util
import json
from pathlib import Path
import re
import sys
import types


class Row(dict):
    def __getattr__(self, name):
        try:
            return self[name]
        except KeyError:
            raise AttributeError(name) from None


class FakeQuery:
    def __init__(self, rows):
        self.rows = [Row(row) for row in rows]

    def run(self, as_dict=False):
        assert as_dict is True
        return self.rows


frappe = types.ModuleType("frappe")
frappe_utils = types.ModuleType("frappe.utils")
frappe._ = lambda text: text
frappe.whitelist = lambda: lambda func: func
frappe.session = types.SimpleNamespace(user="employee@example.com")
frappe.defaults = types.SimpleNamespace(
    get_user_default=lambda key: "Demo Company",
    get_global_default=lambda key: "AFN",
)
frappe.logger = lambda name: types.SimpleNamespace(debug=lambda *args: None, warning=lambda *args: None)
frappe_utils.cint = lambda x: int(x or 0)
frappe_utils.flt = lambda x: float(x or 0)
frappe_utils.getdate = lambda x: x if isinstance(x, date) else date.fromisoformat(str(x)[:10])
frappe_utils.nowdate = lambda: "2026-11-07"
frappe_utils.get_first_day = lambda x: x.replace(day=1)
frappe_utils.add_months = lambda x, offset: date(
    x.year + (x.month - 1 + offset) // 12,
    (x.month - 1 + offset) % 12 + 1, min(x.day, 28)
)
frappe_utils.strip_html_tags = lambda x: re.sub(r"<[^>]*>", "", x)
for key in ("cint", "flt", "getdate", "nowdate",
            "get_first_day", "add_months", "strip_html_tags"):
    setattr(frappe_utils, key, getattr(frappe_utils, key))
sys.modules["frappe"] = frappe
sys.modules["frappe.utils"] = frappe_utils

# ERPNext supplies the company-specific April-to-March fiscal year.
erpnext = types.ModuleType("erpnext")
erpnext_accounts = types.ModuleType("erpnext.accounts")
erpnext_accounts_utils = types.ModuleType("erpnext.accounts.utils")
erpnext_accounts_utils.get_fiscal_year = lambda posting_date, company=None: (
    "FY 2026-27", date(2026, 4, 1), date(2027, 3, 31),
) if company == "Demo Company" else (_ for _ in ()).throw(ValueError("Invalid company"))
sys.modules["erpnext"] = erpnext
sys.modules["erpnext.accounts"] = erpnext_accounts
sys.modules["erpnext.accounts.utils"] = erpnext_accounts_utils

source = Path(__file__).resolve().parents[1] / "saas_theme" / "home.py"
spec = importlib.util.spec_from_file_location("saas_theme_home_under_test", source)
home = importlib.util.module_from_spec(spec)
spec.loader.exec_module(home)

readable = set()
datasets = {}
audit_rows = {}
queries = []
query_rows = {}


def can_read(doctype, ptype="read", doc=None, user=None):
    assert ptype == "read"
    if doc:
        return (doctype, doc) in readable
    return doctype in readable


def get_list(doctype, fields=None, filters=None, order_by=None, limit_page_length=None):
    assert doctype in readable, "Permission-denied read attempted: " + doctype
    rows = datasets.get(doctype, [])
    if doctype == "Account":
        for field, operator, value in filters or []:
            if field == "root_type" and operator == "=":
                rows = [row for row in rows if row.get(field) == value]
            if field == "is_group" and operator == "=":
                rows = [row for row in rows if row.get(field, 0) == value]
            if field == "account_type" and operator == "in":
                rows = [row for row in rows if row.get(field) in value]
    return [Row(x) for x in rows]


def get_all(doctype, fields=None, filters=None, order_by=None, limit_page_length=None):
    return [Row(x) for x in audit_rows.get(doctype, [])]


def qb_get_query(doctype, fields, filters, group_by=None, ignore_permissions=True, or_filters=None):
    assert ignore_permissions is False, "Aggregates MUST enforce user permissions"
    assert doctype in readable
    queries.append((doctype, fields, filters, group_by, or_filters))
    if doctype == "GL Entry" and group_by == "posting_date":
        account_filter = next((item[2] for item in filters if
                               item[0] == "account" and item[1] == "in"), [])
        if "Income - Demo" in account_filter:
            return FakeQuery(query_rows.get(("GL Entry", "Income"), []))
        if "Expense - Demo" in account_filter:
            return FakeQuery(query_rows.get(("GL Entry", "Expense"), []))
    return FakeQuery(query_rows.get((doctype, group_by), []))


frappe.has_permission = can_read
frappe.get_list = get_list
frappe.get_all = get_all
frappe.qb = types.SimpleNamespace(get_query=qb_get_query)

# A user with no access must not trigger a restricted query or see KPI placeholders.
denied = home.get_dashboard_overview()
assert denied["kpis"] == {}, denied
assert denied["trend"] is None and denied["production"] is None
assert denied["invoices"] is None and denied["heatmap"] is None
assert queries == []

# One submitted invoice: proper translated count, never the literal {0};
# growth percentage is undefined when the previous month had no sales.
readable.update({"Sales Invoice", "Customer", "Supplier", "Company"})
datasets.update({
    "Company": [dict(name="Demo Company", default_currency="AFN",
                     default_finance_book="Main Book")],
    "Customer": [dict(name="CUST-001")],
    "Supplier": [dict(name="SUP-001")],
    "Sales Invoice": [dict(
        name="SI-1", posting_date="2026-11-06", posting_time="10:00:00",
        base_net_total=17000, base_grand_total=17000,
        outstanding_amount=0, conversion_rate=1,
    )],
})
overview = home.get_dashboard_overview()
assert overview["currency"] == "AFN"
assert overview["heatmap"]["times"] == [
    "00:00–10:59", "11:00–13:59", "14:00–16:59", "17:00–19:59", "20:00–23:59",
]
assert [home._heatmap_bucket(h) for h in (0, 10, 11, 13, 14, 16, 17, 19, 20, 23)] == [
    0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
]
assert "revenue" not in overview["kpis"], "Invoice totals must not masquerade as P&L revenue"
assert overview["invoices"]["paid_count"] == 1
assert overview["invoices"]["unpaid_count"] == 0
assert "cash" not in overview["kpis"]
assert "stock_value" not in overview["kpis"]

# Company-scoped balances: GL figures are aggregated with permission checks,
# using debit-credit for assets and credit-debit for liabilities.
readable.update({"GL Entry", "Account", "Warehouse", "Bin", "Stock Entry"})
datasets.update({
    "Account": [
        dict(name="Cash", account_type="Cash"),
        dict(name="Bank", account_type="Bank"),
        dict(name="Receivable", account_type="Receivable"),
        dict(name="Payable", account_type="Payable"),
        dict(name="Income - Demo", root_type="Income", is_group=0),
        dict(name="Expense - Demo", root_type="Expense", is_group=0),
    ],
    "Warehouse": [dict(name="Stores")],
    "Stock Entry": [dict(name="STE-1", posting_date="2026-11-06")],
})
query_rows[("GL Entry", "account")] = [
    dict(account="Cash", total_debit=1000, total_credit=100),
    dict(account="Bank", total_debit=800, total_credit=200),
    dict(account="Receivable", total_debit=1200, total_credit=400),
    dict(account="Payable", total_debit=200, total_credit=500),
]
query_rows[("GL Entry", "Income")] = [
    dict(posting_date="2026-04-15", total_debit=0, total_credit=2000),
    dict(posting_date="2026-10-15", total_debit=0, total_credit=3000),
    dict(posting_date="2026-11-06", total_debit=600, total_credit=25000),
]
query_rows[("GL Entry", "Expense")] = [
    dict(posting_date="2026-11-02", total_debit=710, total_credit=20),
]
query_rows[("Bin", None)] = [dict(total_stock_value=12500)]
overview = home.get_dashboard_overview()
assert overview["kpis"]["revenue"]["value"] == 29400, overview["kpis"]
assert overview["kpis"]["revenue"]["value"] != 17000
assert overview["kpis"]["revenue"]["delta"] is None
assert overview["kpis"]["revenue"]["note"] == "P&L total income · fiscal year to date"
assert overview["trend"]["revenue"][-1] == 24400
assert overview["trend"]["revenue"][-2] == 3000
assert overview["kpis"]["expenses"]["value"] == 690
assert overview["invoices"]["paid_count"] == 1
assert overview["kpis"]["cash"]["value"] == 1500, overview["kpis"]
assert overview["kpis"]["receivables"]["value"] == 800
assert overview["kpis"]["payables"]["value"] == 300
assert overview["kpis"]["stock_value"]["value"] == 12500
assert overview["production"]["total"] == 1
assert queries and all(q[0] in readable for q in queries)
for doctype, fields, filters, group_by, or_filters in queries:
    if doctype == "GL Entry" and group_by == "posting_date":
        assert ["company", "=", "Demo Company"] in filters
        assert ["is_cancelled", "=", 0] in filters
        assert ["voucher_type", "!=", "Period Closing Voucher"] in filters
        assert ["finance_book", "is", "not set"] in or_filters
        assert ["finance_book", "=", ""] in or_filters
        assert ["finance_book", "=", "Main Book"] in or_filters
        assert ["finance_book", "=", "Other Book"] not in or_filters
        if ["account", "in", ["Income - Demo"]] in filters:
            assert ["posting_date", ">=", date(2026, 4, 1)] in filters

# The feed must load from Version ONLY, never Comment. It includes the
# permitted document but not sensitive field values or inaccessible records.
readable.update({("Sales Invoice", "SI-1")})
audit_rows.update({
    "Comment": [dict(
        creation="2026-11-07 09:00:00", owner="alice@example.com",
        comment_by="Alice", comment_type="Submitted",
        reference_doctype="Sales Invoice", reference_name="SI-1",
    )],
    "Version": [
        dict(creation="2026-11-07 10:00:00", owner="bob@example.com",
             ref_doctype="Sales Invoice", docname="SI-1",
             data=json.dumps({"changed": [["status", "Draft", "Submitted"]]})),
        dict(creation="2026-11-07 11:00:00", owner="admin@example.com",
             ref_doctype="Salary Slip", docname="SECRET-1",
             data=json.dumps({"changed": [["salary", 1, 100000]]})),
    ],
})
activity = home.get_recent_activity(limit=9)
assert len(activity["items"]) == 1, activity
assert activity["items"][0]["actor"] == "bob@example.com"
assert activity["items"][0]["description"] == "1 field changed"
assert activity["summary"] == {"updated": 1}
assert "Alice" not in str(activity)
assert "100000" not in str(activity)
assert "SECRET-1" not in str(activity)

# custom_allowed_roles on Sidebar is a *child table*; only users with an
# allowed role can see that sidebar in Home Quick Access AND its modal.
class FakeMeta:
    def __init__(self, fields):
        self._map = fields if isinstance(fields, dict) else {f.fieldname: f for f in fields}
        self.fields = list(self._map.values())

    def get_field(self, name):
        return self._map.get(name)


meta = {
    "Sidebar": FakeMeta({
        "custom_allowed_roles": types.SimpleNamespace(
            fieldtype="Table", options="Sidebar Allowed Role"),
        "custom_hidden": types.SimpleNamespace(fieldtype="Check"),
    }),
    "Workspace Sidebar": FakeMeta({}),
    "Sidebar Allowed Role": FakeMeta([types.SimpleNamespace(
        fieldname="role", fieldtype="Link", options="Role",
    )]),
}
frappe.get_meta = lambda doctype: meta[doctype]
frappe.db = types.SimpleNamespace(exists=lambda doctype, name: doctype == "DocType")
frappe.get_roles = lambda user: ["Employee", "Accounts User"]
# The physical Sidebar table has an additional record "Not In List".
# get_all would return it (and ignores permissions), but the user's
# Sidebar List is permission-filtered, and Home Customize must match it.
stored_sidebars = ["Buying", "Accounting", "Manufacturing", "Hidden", "Not In List"]
visible_sidebars = set(stored_sidebars) - {"Not In List"}
frappe.get_all = lambda doctype, fields=None, filters=None, order_by=None, limit_page_length=None: (
    [Row({"name": name}) for name in stored_sidebars]
    if doctype == "Sidebar"
    else [Row(v) for v in audit_rows.get(doctype, [])]
)


def sidebar_list(doctype, fields=None, filters=None, order_by=None,
                 limit_page_length=None, limit_start=0):
    assert doctype == "Sidebar", doctype
    # Catalog enumerates the actual list independently of boot. The named
    # access check then filters permissions and roles from that same set.
    if filters:
        assert filters[0][:2] == ["name", "in"]
        names = set(filters[0][2])
    else:
        names = set(stored_sidebars)
    items = [
        Row({"name": name}) for name in stored_sidebars
        if name in names and name in visible_sidebars
    ]
    if order_by == "name asc":
        items.sort(key=lambda row: row.name)
    return items[limit_start:limit_start + limit_page_length]


frappe.get_list = sidebar_list
docs = {
    ("Sidebar", "Buying"): Row({"custom_allowed_roles": [Row({"role": "Employee"})]}),
    ("Sidebar", "Accounting"): Row({"custom_allowed_roles": [Row({"role": "System Manager"})], "custom_hidden": 0}),
    ("Sidebar", "Manufacturing"): Row({"custom_allowed_roles": [], "custom_hidden": 0}),
    ("Sidebar", "Hidden"): Row({"custom_allowed_roles": [Row({"role": "Employee"})], "custom_hidden": 1}),
}
frappe.get_doc = lambda doctype, name: docs[(doctype, name)]
names = ["Buying", "Accounting", "Manufacturing"]
allowed = home.get_home_sidebar_access(names)
assert allowed == {"allowed": ["Buying", "Manufacturing"]}, allowed

# Geo still appears in Frappe's boot because Module Def can produce a
# computed sidebar when no Sidebar record exists. The Home server catalog
# must NEVER contain it or a stored row filtered from the Sidebar List.
assert "Geo" not in stored_sidebars
assert home.get_home_sidebar_catalog() == {"allowed": ["Buying", "Manufacturing"]}, (
    "Quick Access must enumerate the Sidebar List, not all boot modules"
)
# Hidden Sidebar never appears, even with an allowed role or Administrator.
assert home.get_home_sidebar_access(["Hidden"]) == {"allowed": []}
assert home.get_home_sidebar_access(["Buying", "Hidden"]) == {"allowed": ["Buying"]}
# Frappe v16 computes a fallback navigation for a Module Def after its
# Sidebar document is deleted. Boot can still advertise that module,
# but Customize must never offer it without an existing Sidebar row.
assert home.get_home_sidebar_access(["Deleted Sidebar"]) == {"allowed": []}
assert home.get_home_sidebar_access(["Buying", "Deleted Sidebar"]) == {"allowed": ["Buying"]}
assert home.get_home_sidebar_access(["Not In List"]) == {"allowed": []}, (
    "An existing DB row hidden from Sidebar List must not appear in Customize"
)
assert home.get_home_sidebar_access(["Buying", "Not In List"]) == {"allowed": ["Buying"]}
frappe.session.user = "Administrator"
assert home.get_home_sidebar_access(["Accounting", "Hidden"]) == {"allowed": ["Accounting"]}
assert home.get_home_sidebar_access(["Deleted Sidebar"]) == {"allowed": []}
# Administrator normally sees all, but a custom List permission query
# still makes get_list authoritative if it filters any particular row.
assert home.get_home_sidebar_access(["Not In List"]) == {"allowed": []}
frappe.session.user = "employee@example.com"
assert home.get_home_sidebar_access('["Buying","Accounting"]') == {"allowed": ["Buying"]}
assert home.get_home_sidebar_access(["Accounting"]) == {"allowed": []}
docs[("Sidebar", "Buying")] = Row({"custom_allowed_roles": [Row({"unknown": "Employee"})]})
assert home.get_home_sidebar_access(["Buying"]) == {"allowed": []}  # fail-closed
docs[("Sidebar", "Buying")] = Row({"custom_allowed_roles": []})
assert home.get_home_sidebar_access(["Buying"]) == {"allowed": ["Buying"]}
# Retired Workspace Sidebar documents must never add back entries deleted
# from the modern Sidebar list, even if both DocTypes still exist.
assert home.get_home_sidebar_access(["Legacy"]) == {"allowed": []}
# Older Frappe v16 sites without the modern DocType retain the legacy
# Workspace Sidebar fallback; it still excludes missing records.
previous_exists, previous_get_all, previous_get_list = (
    frappe.db.exists, frappe.get_all, frappe.get_list
)
frappe.db.exists = lambda doctype, name: (
    doctype == "DocType" and name == "Workspace Sidebar"
)
frappe.get_all = lambda doctype, fields=None, filters=None, limit_page_length=None, **kwargs: (
    [Row({"name": "Legacy"}), Row({"name": "Legacy Hidden"})]
    if doctype == "Workspace Sidebar" else []
)
frappe.get_list = lambda doctype, fields=None, filters=None, limit_page_length=None, **kwargs: (
    [Row({"name": "Legacy"})] if doctype == "Workspace Sidebar" else []
)
assert home.get_home_sidebar_access(["Legacy", "Deleted", "Legacy Hidden"]) == {"allowed": ["Legacy"]}
assert home.get_home_sidebar_catalog() == {"allowed": ["Legacy"]}, (
    "Legacy-only installations still enumerate their actual Sidebar List"
)
frappe.db.exists, frappe.get_all, frappe.get_list = (
    previous_exists, previous_get_all, previous_get_list
)
frappe.get_doc = lambda doctype, name: (_ for _ in ()).throw(ValueError("unreadable roles"))
assert home.get_home_sidebar_access(["Accounting"]) == {"allowed": []}

frappe.session.user = "Guest"
assert home.get_home_sidebar_catalog() == {"allowed": []}
assert home.get_dashboard_overview() == {}
assert home.get_recent_activity()["items"] == []
print("Home permission, finance, production, invoice and audit-log tests passed.")
