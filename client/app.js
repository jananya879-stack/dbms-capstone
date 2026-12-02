/* BloodCare front end. Plain JavaScript, no build step. */
(() => {
  "use strict";

  /* ------------------------------------------------------------------ *
   * Constants and helpers
   * ------------------------------------------------------------------ */
  const TOKEN_KEY = "bloodcare.token";
  const GROUPS = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];
  const STOCK_TARGET = 20; // units that fill a bag gauge on the dashboard
  const URGENCY_RANK = { Critical: 0, Urgent: 1, Normal: 2 };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-IN");
  const plural = (n, one, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");
  const fmtShort = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

  function daysUntil(date) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(date); end.setHours(0, 0, 0, 0);
    return Math.round((end - start) / 86400000);
  }
  function relDays(date) {
    const n = daysUntil(date);
    if (n === 0) return "today";
    if (n === 1) return "tomorrow";
    if (n === -1) return "yesterday";
    return n > 0 ? `in ${n} days` : `${-n} days ago`;
  }

  /** "A+" -> A<sup>+</sup> */
  const groupLabel = (g) => esc(g).replace(/([+-])$/, (m) => `<sup>${m === "-" ? "&minus;" : "+"}</sup>`);
  const groupPill = (g) => `<span class="group">${groupLabel(g)}</span>`;
  const chip = (text, kind = "") => `<span class="chip ${kind}">${esc(text)}</span>`;

  const STATUS_KIND = { Pending: "warn", Approved: "info", Fulfilled: "ok", Rejected: "bad", Available: "ok", Reserved: "info", Distributed: "plain", Expired: "bad", Discarded: "plain" };
  const statusChip = (s) => chip(s, STATUS_KIND[s] || "");
  const urgencyChip = (u) => chip(u, u === "Critical" ? "bad" : u === "Urgent" ? "warn" : "plain");

  /* ------------------------------------------------------------------ *
   * Icons (stroke icons, 24px grid)
   * ------------------------------------------------------------------ */
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    donors: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    inventory: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    donations: '<path d="M12 2.7c3.4 4 6 7.3 6 10.8a6 6 0 0 1-12 0c0-3.5 2.6-6.8 6-10.8z"/><path d="M12 11v5M9.5 13.5h5"/>',
    hospitals: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 7v6M9 10h6M10 21v-4h4v4"/>',
    requests: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
    distributions: '<rect x="1" y="4" width="14" height="12" rx="1"/><path d="M15 8h4l4 4v4h-8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    menu: '<path d="M3 12h18M3 6h18M3 18h18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    check: '<path d="m20 6-11 11-5-5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1 7.8 7.8 7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

  /* ------------------------------------------------------------------ *
   * API client
   * ------------------------------------------------------------------ */
  const session = {
    get token() { return localStorage.getItem(TOKEN_KEY); },
    set token(v) { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); },
  };

  async function api(path, { method = "GET", body } = {}) {
    let res;
    try {
      res = await fetch("/api" + path, {
        method,
        headers: { "Content-Type": "application/json", ...(session.token ? { Authorization: "Bearer " + session.token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Error("Cannot reach the server. Check that it is running and try again.");
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "/auth/login") {
      signOut("Your session has ended. Please sign in again.");
      throw new Error(data.message || "Not signed in");
    }
    if (!res.ok) throw new Error(data.message || "Something went wrong. Please try again.");
    return data;
  }

  /* ------------------------------------------------------------------ *
   * Toasts
   * ------------------------------------------------------------------ */
  function toast(message, type = "success") {
    const el = document.createElement("div");
    el.className = "toast " + (type === "error" ? "error" : "");
    el.innerHTML = `${icon(type === "error" ? "alert" : "check")}<span>${esc(message)}</span>`;
    const stack = $("#toasts");
    stack.appendChild(el);
    while (stack.children.length > 3) stack.firstElementChild.remove(); // keep the stack short
    setTimeout(() => el.remove(), type === "error" ? 6500 : 3500);
  }

  /* ------------------------------------------------------------------ *
   * Modal, form and confirm dialogs
   * ------------------------------------------------------------------ */
  function openModal({ title, body, footer, small = false, onClose }) {
    const previous = document.activeElement;
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.innerHTML = `
      <section class="modal ${small ? "small" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
        ${body}${footer || ""}
      </section>`;
    document.body.appendChild(overlay);

    const close = () => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      previous?.focus?.();
      onClose?.();
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
    $$("[data-close]", overlay).forEach((b) => b.addEventListener("click", close));

    const first = $("input:not([type=hidden]), select, textarea", overlay) || $(".btn-primary", overlay);
    first?.focus();
    return { overlay, close };
  }

  function fieldHTML(f, value) {
    const v = value ?? f.default ?? "";
    const attrs = [f.required ? "required" : "", f.min !== undefined ? `min="${f.min}"` : "", f.max !== undefined ? `max="${f.max}"` : "",
      f.maxlength ? `maxlength="${f.maxlength}"` : "", f.pattern ? `pattern="${f.pattern}"` : "", f.title ? `title="${esc(f.title)}"` : "",
      f.placeholder ? `placeholder="${esc(f.placeholder)}"` : "", f.inputmode ? `inputmode="${f.inputmode}"` : ""].join(" ");
    let control;
    if (f.options) {
      const opts = f.options.map((o) => {
        const x = typeof o === "string" ? { value: o, label: o } : o;
        return `<option value="${esc(x.value)}" ${String(x.value) === String(v) ? "selected" : ""} ${x.disabled ? "disabled" : ""}>${esc(x.label)}</option>`;
      }).join("");
      control = `<select name="${f.name}" ${attrs}>${f.placeholderOption ? `<option value="">${esc(f.placeholderOption)}</option>` : ""}${opts}</select>`;
    } else if (f.type === "textarea") {
      control = `<textarea name="${f.name}" ${attrs}>${esc(v)}</textarea>`;
    } else {
      control = `<input name="${f.name}" type="${f.type || "text"}" value="${esc(v)}" ${attrs}>`;
    }
    return `<label class="${f.full ? "full" : ""}">${esc(f.label)}${control}${f.hint ? `<span class="field-hint">${esc(f.hint)}</span>` : ""}</label>`;
  }

  /** Opens a form in a modal. onSubmit(data) may throw to show an error inside the dialog. */
  function openForm({ title, fields, values = {}, submitLabel = "Save", onSubmit }) {
    const body = `<form novalidate><div class="modal-body">
        <div class="form-error" role="alert" hidden></div>
        <div class="form-grid" style="margin-top:0">${fields.map((f) => fieldHTML(f, values[f.name])).join("")}</div></div>
        <div class="modal-foot"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-primary">${esc(submitLabel)}</button></div></form>`;
    const { overlay, close } = openModal({ title, body });
    const form = $("form", overlay);
    const errBox = $(".form-error", overlay);
    errBox.style.marginBottom = "14px";

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const data = Object.fromEntries(new FormData(form));
      const btn = $(".btn-primary", form);
      btn.disabled = true;
      try {
        await onSubmit(data);
        close();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.hidden = false;
        btn.disabled = false;
      }
    });
    return { close };
  }

  function confirmDialog({ title, message, confirmLabel = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const { overlay, close } = openModal({
        title, small: true, onClose: () => done(false),
        body: `<div class="modal-body"><p>${message}</p></div>`,
        footer: `<div class="modal-foot"><button class="btn" data-close>Cancel</button><button class="btn ${danger ? "btn-danger solid" : "btn-primary"}" data-ok>${esc(confirmLabel)}</button></div>`,
      });
      $("[data-ok]", overlay).addEventListener("click", () => { done(true); close(); });
    });
  }

  /* ------------------------------------------------------------------ *
   * Shared view pieces
   * ------------------------------------------------------------------ */
  function emptyState(title, text, actionHTML = "") {
    return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHTML}</div>`;
  }
  function tableCard(headers, rowsHTML, empty) {
    if (!rowsHTML) return `<div class="card">${empty}</div>`;
    const head = headers.map((h) => (typeof h === "string" ? `<th>${h}</th>` : `<th class="${h.cls || ""}">${h.label}</th>`)).join("");
    return `<div class="card table-card"><div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rowsHTML}</tbody></table></div></div>`;
  }
  const loadingView = () => `<div class="kpis"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div><div class="skeleton block"></div>`;
  const searchBox = (id, placeholder) => `<div class="grow">${icon("search")}<input id="${id}" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></div>`;
  const groupFilter = (id) => `<select id="${id}" aria-label="Filter by blood group"><option value="">All blood groups</option>${GROUPS.map((g) => `<option>${g}</option>`).join("")}</select>`;

  /* ------------------------------------------------------------------ *
   * Pages
   * ------------------------------------------------------------------ */
  let renderToken = 0; // bumped on every render so slow, outdated responses are ignored
  const state = { page: "dashboard", user: null, donors: [], hospitals: [] };
  const filters = {
    donors: { q: "", group: "", eligible: "" },
    inventory: { group: "", status: "Available" },
    requests: { status: "All" },
  };

  const PAGES = {
    dashboard: { title: "Dashboard", icon: "dashboard", render: pageDashboard },
    donors: { title: "Donors", icon: "donors", render: pageDonors },
    inventory: { title: "Blood inventory", icon: "inventory", render: pageInventory },
    donations: { title: "Donations", icon: "donations", render: pageDonations },
    hospitals: { title: "Hospitals", icon: "hospitals", render: pageHospitals },
    requests: { title: "Blood requests", icon: "requests", render: pageRequests },
    distributions: { title: "Distribution", icon: "distributions", render: pageDistributions },
  };
  const NAV_LABELS = { dashboard: "Dashboard", donors: "Donors", inventory: "Inventory", donations: "Donations", hospitals: "Hospitals", requests: "Requests", distributions: "Distribution" };

  const setHeader = (sub, actionsHTML = "") => {
    $("#pageSub").textContent = sub || "";
    $("#pageActions").innerHTML = actionsHTML;
  };
  const addBtn = (action, label) => `<button class="btn btn-primary" data-action="${action}">${icon("plus")}<span>${esc(label)}</span></button>`;

  function setNavCount(n) {
    const el = $('[data-page="requests"] .nav-count');
    if (!el) return;
    el.textContent = n; el.hidden = !n;
  }

  /* ---------- Dashboard ---------- */
  async function pageDashboard() {
    const t = renderToken;
    const d = await api("/dashboard");
    if (t !== renderToken) return;
    setNavCount(d.pendingRequests);
    setHeader(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));

    const critical = d.groups.filter((g) => g.level === "critical");
    const low = d.groups.filter((g) => g.level === "low");
    const alerts = [];
    if (critical.length) alerts.push({ kind: "bad", icon: "alert", href: "inventory", title: `${critical.map((g) => g.bloodGroup).join(", ")} critically low`, text: critical.map((g) => `${g.bloodGroup}: ${plural(g.units, "unit")}`).join(", ") + ". Arrange donors or a camp." });
    if (low.length) alerts.push({ kind: "warn", icon: "layers", href: "inventory", title: `${low.map((g) => g.bloodGroup).join(", ")} running low`, text: `Fewer than ${d.thresholds.low} units available.` });
    if (d.urgentRequests) alerts.push({ kind: "bad", icon: "heart", href: "requests", title: `${plural(d.urgentRequests, "urgent request")} open`, text: "Urgent or critical requests are waiting to be fulfilled." });
    if (d.expiringSoon) alerts.push({ kind: "warn", icon: "clock", href: "inventory", title: `${plural(d.expiringSoon, "unit")} expiring soon`, text: `Expires within ${d.thresholds.expiringDays} days. Use these first.` });
    if (d.expired) alerts.push({ kind: "warn", icon: "trash", href: "inventory", title: `${plural(d.expired, "expired unit")} removed`, text: "Expired units are excluded from available stock." });

    $("#content").innerHTML = `
      <div class="kpis">
        <div class="card kpi"><div class="label">Registered donors ${icon("donors")}</div><div class="value">${num(d.donors)}</div><div class="note"><b>${num(d.eligibleDonors)}</b> eligible to donate now</div></div>
        <div class="card kpi"><div class="label">Units in stock ${icon("inventory")}</div><div class="value">${num(d.units)}</div><div class="note">Available and not expired</div></div>
        <div class="card kpi ${d.urgentRequests ? "bad" : ""}"><div class="label">Pending requests ${icon("requests")}</div><div class="value">${num(d.pendingRequests)}</div><div class="note"><b>${num(d.urgentRequests)}</b> urgent or critical</div></div>
        <div class="card kpi ${d.expiringSoon ? "warn" : ""}"><div class="label">Expiring within ${d.thresholds.expiringDays} days ${icon("clock")}</div><div class="value">${num(d.expiringSoon)}</div><div class="note">${d.expiringSoon ? "<b>Use first</b>, oldest units go out first" : "Nothing close to expiry"}</div></div>
      </div>

      <div class="dash-grid">
        <section class="card">
          <div class="card-head"><h2>Stock by blood group</h2><a class="link-btn" href="#inventory">Open inventory</a></div>
          <div class="card-body">
            <div class="rack">${d.groups.map(bagTile).join("")}</div>
            <p class="rack-note">Each bag fills towards a ${STOCK_TARGET}-unit shelf target. Low means fewer than ${d.thresholds.low} units; critical means ${d.thresholds.critical} or fewer.</p>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Needs attention</h2></div>
          <div class="card-body">
            <ul class="attention">${alerts.length
              ? alerts.map((a) => `<li><a class="${a.kind}" href="#${a.href}">${icon(a.icon)}<div><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div></a></li>`).join("")
              : `<li><div class="ok">${icon("check")}<div><b>All clear</b><span>Stock is healthy and no requests are waiting.</span></div></div></li>`}</ul>
          </div>
        </section>
      </div>

      <div class="two-col">
        <section class="card table-card">
          <div class="card-head" style="padding-bottom:12px"><h2>Recent requests</h2><a class="link-btn" href="#requests">View all</a></div>
          ${d.recentRequests.length ? `<div class="table-scroll"><table><thead><tr><th>Hospital</th><th>Group</th><th class="num">Units</th><th>Status</th></tr></thead><tbody>
            ${d.recentRequests.map((r) => `<tr><td><span class="main-line">${esc(r.hospital?.hospitalName || "Deleted hospital")}</span><span class="sub">${esc(r.patientCode || "No patient code")} &middot; ${fmtShort(r.requestDate)}</span></td><td>${groupPill(r.bloodGroup)}</td><td class="num">${r.quantity}</td><td>${statusChip(r.requestStatus)}</td></tr>`).join("")}
          </tbody></table></div>` : emptyState("No requests yet", "Requests from hospitals will appear here.")}
        </section>
        <section class="card">
          <div class="card-head"><h2>Recent donations</h2><a class="link-btn" href="#donations">View all</a></div>
          <div class="card-body">${d.recentDonations.length ? `<ul class="mini-list">${d.recentDonations.map((x) => `<li>${groupPill(x.bloodGroup)}<div class="grow"><b>${esc(x.donor?.donorName || "Unknown donor")}</b><span>${fmtDate(x.donationDate)}</span></div><span class="muted num">${plural(x.quantity, "unit")}</span></li>`).join("")}</ul>` : emptyState("No donations yet", "Recorded donations will appear here.")}</div>
        </section>
      </div>`;
  }

  function bagTile(g) {
    const pct = Math.min(1, g.units / STOCK_TARGET);
    const bodyTop = 14, bodyH = 62;
    const fillH = Math.round(bodyH * pct);
    const clipId = "bag-" + g.bloodGroup.replace("+", "p").replace("-", "n");
    const body = "M10 14h44a4 4 0 0 1 4 4v46a14 14 0 0 1-14 14H20A14 14 0 0 1 6 64V18a4 4 0 0 1 4-4z";
    const flag = g.level === "critical" ? "Critical" : g.level === "low" ? "Low" : "";
    return `<div class="bag-tile ${g.level}">
      <svg class="bag" viewBox="0 0 64 88" aria-hidden="true">
        <defs><clipPath id="${clipId}"><path d="${body}"/></clipPath></defs>
        <path class="tube" d="M32 14V4M26 4h12"/>
        <path class="shell" d="${body}"/>
        <rect class="liquid" x="0" y="${bodyTop + bodyH + 2 - fillH}" width="64" height="${fillH + 12}" clip-path="url(#${clipId})"/>
        <path class="outline" d="${body}"/>
      </svg>
      <div><div class="bag-name">${groupLabel(g.bloodGroup)}</div><div class="bag-units">${plural(g.units, "unit")}</div>${flag ? `<span class="bag-flag">${flag}</span>` : ""}</div>
    </div>`;
  }

  /* ---------- Donors ---------- */
  async function pageDonors() {
    const t = renderToken;
    const donors = await api("/donors");
    if (t !== renderToken) return;
    state.donors = donors;
    setHeader("People registered to donate blood", addBtn("donor-add", "Add donor"));
    const f = filters.donors;
    $("#content").innerHTML = `
      <div class="toolbar">
        ${searchBox("donorSearch", "Search name, phone or email")}
        ${groupFilter("donorGroup")}
        <select id="donorEligible" aria-label="Filter by eligibility"><option value="">All donors</option><option value="yes">Eligible now</option><option value="no">Not yet eligible</option></select>
        <span class="count" id="donorCount"></span>
      </div>
      <div id="tableHost"></div>`;
    $("#donorSearch").value = f.q; $("#donorGroup").value = f.group; $("#donorEligible").value = f.eligible;
    $("#donorSearch").addEventListener("input", (e) => { f.q = e.target.value; drawDonors(); });
    $("#donorGroup").addEventListener("change", (e) => { f.group = e.target.value; drawDonors(); });
    $("#donorEligible").addEventListener("change", (e) => { f.eligible = e.target.value; drawDonors(); });
    drawDonors();
  }

  const isEligible = (d) => !d.nextEligibleDate || new Date(d.nextEligibleDate) <= new Date();

  function drawDonors() {
    const f = filters.donors, q = f.q.trim().toLowerCase();
    const list = state.donors.filter((d) =>
      (!q || [d.donorName, d.phone, d.email].join(" ").toLowerCase().includes(q)) &&
      (!f.group || d.bloodGroup === f.group) &&
      (!f.eligible || (f.eligible === "yes") === isEligible(d)));
    $("#donorCount").textContent = `${num(list.length)} of ${num(state.donors.length)} donors`;

    const rows = list.map((d) => `<tr>
      <td><span class="main-line">${esc(d.donorName)}</span><span class="sub">${esc(d.email || d.address || "")}</span></td>
      <td>${groupPill(d.bloodGroup)}</td>
      <td class="nowrap">${d.age}${d.gender ? ", " + esc(d.gender) : ""}</td>
      <td class="nowrap">${esc(d.phone)}</td>
      <td class="nowrap">${d.lastDonationDate ? fmtDate(d.lastDonationDate) : '<span class="muted">Never</span>'}</td>
      <td>${isEligible(d) ? chip("Eligible", "ok") : chip("From " + fmtShort(d.nextEligibleDate), "warn")}</td>
      <td class="actions"><div class="row-actions">
        <button class="icon-btn" data-action="donor-donate" data-id="${d._id}" title="Record donation" aria-label="Record donation for ${esc(d.donorName)}">${icon("donations")}</button>
        <button class="icon-btn" data-action="donor-edit" data-id="${d._id}" title="Edit" aria-label="Edit ${esc(d.donorName)}">${icon("edit")}</button>
        <button class="icon-btn danger" data-action="donor-delete" data-id="${d._id}" title="Delete" aria-label="Delete ${esc(d.donorName)}">${icon("trash")}</button>
      </div></td></tr>`).join("");

    const none = state.donors.length
      ? emptyState("No donors match", "Try a different search or clear the filters.")
      : emptyState("No donors registered", "Add your first donor to start recording donations.", `<button class="btn btn-primary" data-action="donor-add">${icon("plus")}Add donor</button>`);
    $("#tableHost").innerHTML = tableCard(["Donor", "Blood group", "Age", "Phone", "Last donation", "Eligibility", ""], rows, none);
  }

  const donorFields = [
    { label: "Full name", name: "donorName", required: true, maxlength: 80, full: true },
    { label: "Age", name: "age", type: "number", required: true, min: 18, max: 65, hint: "Donors must be 18 to 65." },
    { label: "Gender", name: "gender", options: ["Male", "Female", "Other"], placeholderOption: "Select" },
    { label: "Blood group", name: "bloodGroup", options: GROUPS, required: true, placeholderOption: "Select" },
    { label: "Phone", name: "phone", type: "tel", required: true, pattern: "\\+?[0-9 \\-]{7,18}", title: "7 to 15 digits, optional + prefix", inputmode: "tel" },
    { label: "Email", name: "email", type: "email", full: true },
    { label: "Address", name: "address", full: true, maxlength: 200 },
  ];

  function donorForm(donor) {
    const editing = !!donor;
    openForm({
      title: editing ? "Edit donor" : "Add donor",
      fields: donorFields, values: donor || {}, submitLabel: editing ? "Save changes" : "Add donor",
      onSubmit: async (data) => {
        data.age = Number(data.age);
        await api(editing ? `/donors/${donor._id}` : "/donors", { method: editing ? "PUT" : "POST", body: data });
        toast(editing ? "Donor updated" : "Donor added");
        render();
      },
    });
  }

  /* ---------- Donations ---------- */
  async function pageDonations() {
    const t = renderToken;
    const [donations, donors] = await Promise.all([api("/donations"), api("/donors")]);
    if (t !== renderToken) return;
    state.donors = donors;
    setHeader("Every donation adds a unit to inventory, valid for 42 days", addBtn("donation-add", "Record donation"));
    const rows = donations.map((x) => `<tr>
      <td class="nowrap">${fmtDate(x.donationDate)}</td>
      <td><span class="main-line">${esc(x.donor?.donorName || "Deleted donor")}</span><span class="sub">${esc(x.donor?.phone || "")}</span></td>
      <td>${groupPill(x.bloodGroup)}</td>
      <td class="num">${x.quantity}</td>
      <td>${esc(x.notes || "")}</td></tr>`).join("");
    $("#content").innerHTML = tableCard(["Date", "Donor", "Blood group", { label: "Units", cls: "num" }, "Notes"], rows,
      emptyState("No donations recorded", "Record a donation to add blood to inventory.", `<button class="btn btn-primary" data-action="donation-add">${icon("plus")}Record donation</button>`));
  }

  async function donationForm(preselectId) {
    if (!state.donors.length) state.donors = await api("/donors");
    if (!state.donors.length) { toast("Add a donor first, then record their donation.", "error"); return; }
    const chosen = preselectId && state.donors.find((d) => d._id === preselectId);
    if (chosen && !isEligible(chosen)) { toast(`${chosen.donorName} can donate again from ${fmtDate(chosen.nextEligibleDate)}.`, "error"); return; }
    const options = state.donors.map((d) => {
      const ok = isEligible(d);
      return { value: d._id, label: `${d.donorName} (${d.bloodGroup})${ok ? "" : ` - eligible from ${fmtShort(d.nextEligibleDate)}`}`, disabled: !ok };
    });
    const firstOk = options.find((o) => !o.disabled);
    openForm({
      title: "Record donation", submitLabel: "Save donation",
      values: { donor: preselectId || firstOk?.value, donationDate: todayISO(), quantity: "1" },
      fields: [
        { label: "Donor", name: "donor", options, required: true, full: true, hint: "Donors who gave blood in the last 56 days are greyed out." },
        { label: "Donation date", name: "donationDate", type: "date", required: true, max: todayISO() },
        { label: "Units collected", name: "quantity", options: ["1", "2"], required: true },
        { label: "Notes", name: "notes", type: "textarea", full: true, maxlength: 300 },
      ],
      onSubmit: async (data) => {
        data.quantity = Number(data.quantity);
        await api("/donations", { method: "POST", body: data });
        toast("Donation recorded and stock updated");
        render();
      },
    });
  }

  /* ---------- Inventory ---------- */
  let inventoryCache = [];
  async function pageInventory() {
    const t = renderToken;
    const data = await api("/inventory");
    if (t !== renderToken) return;
    inventoryCache = data;
    setHeader("Stock on hand, with the earliest expiry first", addBtn("donation-add", "Record donation"));
    const f = filters.inventory;
    const live = inventoryCache.filter((u) => u.status === "Available");
    const total = live.reduce((s, u) => s + u.quantity, 0);
    const soon = live.filter((u) => daysUntil(u.expiryDate) <= 7).reduce((s, u) => s + u.quantity, 0);
    const expired = inventoryCache.filter((u) => u.status === "Expired").reduce((s, u) => s + u.quantity, 0);

    $("#content").innerHTML = `
      <div class="summary">
        <div><b>${num(total)}</b><span>Units available</span></div>
        <div><b>${num(soon)}</b><span>Expiring within 7 days</span></div>
        <div><b>${num(expired)}</b><span>Expired</span></div>
      </div>
      <div class="toolbar">
        ${groupFilter("invGroup")}
        <select id="invStatus" aria-label="Filter by status"><option value="">All statuses</option>${["Available", "Distributed", "Expired", "Discarded"].map((s) => `<option>${s}</option>`).join("")}</select>
        <span class="count" id="invCount"></span>
      </div>
      <div id="tableHost"></div>`;
    $("#invGroup").value = f.group; $("#invStatus").value = f.status;
    $("#invGroup").addEventListener("change", (e) => { f.group = e.target.value; drawInventory(); });
    $("#invStatus").addEventListener("change", (e) => { f.status = e.target.value; drawInventory(); });
    drawInventory();
  }

  function drawInventory() {
    const f = filters.inventory;
    const list = inventoryCache.filter((u) => (!f.group || u.bloodGroup === f.group) && (!f.status || u.status === f.status));
    $("#invCount").textContent = `${num(list.reduce((s, u) => s + u.quantity, 0))} units in ${num(list.length)} batches`;
    const rows = list.map((u) => {
      const n = daysUntil(u.expiryDate);
      const open = u.status === "Available";
      const expChip = !open ? "" : n <= 7 ? chip(relDays(u.expiryDate), n <= 2 ? "bad" : "warn") : `<span class="muted">${relDays(u.expiryDate)}</span>`;
      return `<tr>
        <td>${groupPill(u.bloodGroup)}</td>
        <td class="num">${u.quantity}</td>
        <td>${u.donor?.donorName ? esc(u.donor.donorName) : `<span class="muted">${esc(u.source || "Unknown source")}</span>`}</td>
        <td class="nowrap">${fmtDate(u.collectionDate)}</td>
        <td class="nowrap">${fmtDate(u.expiryDate)}<span class="sub">${expChip}</span></td>
        <td>${statusChip(u.status)}</td>
        <td class="actions">${open ? `<button class="btn btn-sm btn-danger" data-action="unit-discard" data-id="${u._id}" data-group="${esc(u.bloodGroup)}">Discard</button>` : ""}</td></tr>`;
    }).join("");
    $("#tableHost").innerHTML = tableCard(["Blood group", { label: "Units", cls: "num" }, "Donor or source", "Collected", "Expires", "Status", ""], rows,
      emptyState("No stock matches", inventoryCache.length ? "Change the filters to see other batches." : "Record a donation to add the first units."));
  }

  /* ---------- Hospitals ---------- */
  async function pageHospitals() {
    const t = renderToken;
    const data = await api("/hospitals");
    if (t !== renderToken) return;
    state.hospitals = data;
    setHeader("Facilities that can request blood", addBtn("hospital-add", "Add hospital"));
    const rows = state.hospitals.map((h) => `<tr>
      <td><span class="main-line">${esc(h.hospitalName)}</span><span class="sub">${esc(h.email || "")}</span></td>
      <td>${esc(h.contactPerson || "-")}</td><td class="nowrap">${esc(h.phone)}</td><td>${esc(h.address || "-")}</td>
      <td class="actions"><div class="row-actions">
        <button class="icon-btn" data-action="hospital-edit" data-id="${h._id}" title="Edit" aria-label="Edit ${esc(h.hospitalName)}">${icon("edit")}</button>
        <button class="icon-btn danger" data-action="hospital-delete" data-id="${h._id}" title="Delete" aria-label="Delete ${esc(h.hospitalName)}">${icon("trash")}</button>
      </div></td></tr>`).join("");
    $("#content").innerHTML = tableCard(["Hospital", "Contact person", "Phone", "Address", ""], rows,
      emptyState("No hospitals registered", "Register a hospital before creating blood requests.", `<button class="btn btn-primary" data-action="hospital-add">${icon("plus")}Add hospital</button>`));
  }

  function hospitalForm(h) {
    const editing = !!h;
    openForm({
      title: editing ? "Edit hospital" : "Add hospital", submitLabel: editing ? "Save changes" : "Add hospital", values: h || {},
      fields: [
        { label: "Hospital name", name: "hospitalName", required: true, full: true, maxlength: 120 },
        { label: "Contact person", name: "contactPerson", maxlength: 80 },
        { label: "Phone", name: "phone", type: "tel", required: true, pattern: "\\+?[0-9 \\-]{7,18}", title: "7 to 15 digits, optional + prefix", inputmode: "tel" },
        { label: "Email", name: "email", type: "email", full: true },
        { label: "Address", name: "address", full: true, maxlength: 200 },
      ],
      onSubmit: async (data) => {
        await api(editing ? `/hospitals/${h._id}` : "/hospitals", { method: editing ? "PUT" : "POST", body: data });
        toast(editing ? "Hospital updated" : "Hospital added");
        render();
      },
    });
  }

  /* ---------- Requests ---------- */
  let requestCache = [];
  async function pageRequests() {
    const t = renderToken;
    const data = await api("/requests");
    if (t !== renderToken) return;
    requestCache = data;
    setNavCount(requestCache.filter((r) => r.requestStatus === "Pending").length);
    setHeader("Hospital requests for blood. Compatible stock is matched when you fulfil one.", addBtn("request-add", "New request"));
    $("#content").innerHTML = `<div class="tabs" id="reqTabs" role="tablist"></div><div id="tableHost"></div>`;
    drawRequests();
  }

  function drawRequests() {
    const f = filters.requests;
    const tabs = ["All", "Pending", "Approved", "Fulfilled", "Rejected"];
    const count = (t) => (t === "All" ? requestCache.length : requestCache.filter((r) => r.requestStatus === t).length);
    $("#reqTabs").innerHTML = tabs.map((t) => `<button class="tab ${f.status === t ? "active" : ""}" role="tab" aria-selected="${f.status === t}" data-action="req-tab" data-tab="${t}">${t}<span class="n">${count(t)}</span></button>`).join("");

    const isOpen = (r) => r.requestStatus === "Pending" || r.requestStatus === "Approved";
    const list = requestCache
      .filter((r) => f.status === "All" || r.requestStatus === f.status)
      .sort((a, b) => (isOpen(b) - isOpen(a)) || (isOpen(a) && URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency]) || (new Date(b.requestDate) - new Date(a.requestDate)));

    const rows = list.map((r) => `<tr>
      <td><span class="main-line">${esc(r.hospital?.hospitalName || "Deleted hospital")}</span><span class="sub">${esc(r.patientCode || "No patient code")}${r.notes ? " &middot; " + esc(r.notes) : ""}</span></td>
      <td>${groupPill(r.bloodGroup)}</td><td class="num">${r.quantity}</td>
      <td>${urgencyChip(r.urgency)}</td><td>${statusChip(r.requestStatus)}</td>
      <td class="nowrap">${fmtDate(r.requestDate)}</td>
      <td class="actions">${isOpen(r) ? `<div class="row-actions">
        ${r.requestStatus === "Pending" ? `<button class="btn btn-sm" data-action="req-approve" data-id="${r._id}">Approve</button>` : ""}
        <button class="btn btn-sm btn-primary" data-action="req-fulfill" data-id="${r._id}">Fulfil</button>
        <button class="btn btn-sm btn-danger" data-action="req-reject" data-id="${r._id}">Reject</button></div>` : ""}</td></tr>`).join("");
    $("#tableHost").innerHTML = tableCard(["Hospital and patient", "Blood group", { label: "Units", cls: "num" }, "Urgency", "Status", "Requested", ""], rows,
      emptyState(requestCache.length ? `No ${f.status.toLowerCase()} requests` : "No blood requests yet",
        requestCache.length ? "Choose another tab to see more." : "Create a request when a hospital needs blood.",
        requestCache.length ? "" : `<button class="btn btn-primary" data-action="request-add">${icon("plus")}New request</button>`));
  }

  async function requestForm() {
    state.hospitals = await api("/hospitals");
    if (!state.hospitals.length) { toast("Register a hospital first, then create a request.", "error"); return; }
    openForm({
      title: "New blood request", submitLabel: "Create request",
      values: { quantity: "1", urgency: "Normal" },
      fields: [
        { label: "Hospital", name: "hospital", options: state.hospitals.map((h) => ({ value: h._id, label: h.hospitalName })), required: true, full: true },
        { label: "Patient code", name: "patientCode", maxlength: 40, hint: "Use a code, not the patient's name." },
        { label: "Blood group needed", name: "bloodGroup", options: GROUPS, required: true, placeholderOption: "Select" },
        { label: "Units required", name: "quantity", type: "number", required: true, min: 1, max: 20 },
        { label: "Urgency", name: "urgency", options: ["Normal", "Urgent", "Critical"] },
        { label: "Notes", name: "notes", type: "textarea", full: true, maxlength: 300 },
      ],
      onSubmit: async (data) => {
        data.quantity = Number(data.quantity);
        await api("/requests", { method: "POST", body: data });
        toast("Request created");
        render();
      },
    });
  }

  /* ---------- Distribution ---------- */
  async function pageDistributions() {
    const t = renderToken;
    const list = await api("/distributions");
    if (t !== renderToken) return;
    setHeader("Blood issued to hospitals");
    const rows = list.map((x) => `<tr>
      <td class="nowrap">${fmtDate(x.distributedAt)}<span class="sub">${new Date(x.distributedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span></td>
      <td><span class="main-line">${esc(x.hospital?.hospitalName || "Deleted hospital")}</span><span class="sub">${esc(x.request?.patientCode || "No patient code")}</span></td>
      <td>${groupPill(x.bloodGroup)}</td><td class="num">${x.quantity}</td>
      <td>${(x.breakdown || []).length ? x.breakdown.map((b) => `${b.quantity} &times; ${groupLabel(b.bloodGroup)}`).join(", ") : '<span class="muted">-</span>'}</td>
      <td>${esc(x.issuedBy || "-")}</td></tr>`).join("");
    $("#content").innerHTML = tableCard(["Date", "Hospital and patient", "Requested", { label: "Units", cls: "num" }, "Supplied as", "Issued by"], rows,
      emptyState("Nothing distributed yet", "Fulfil a blood request and the issue will be recorded here."));
  }

  /* ------------------------------------------------------------------ *
   * Actions (event delegation)
   * ------------------------------------------------------------------ */
  const byId = (list, id) => list.find((x) => x._id === id);

  const ACTIONS = {
    logout: () => signOut(),
    menu: () => toggleMenu(),
    "donor-add": () => donorForm(),
    "donor-edit": ({ id }) => donorForm(byId(state.donors, id)),
    "donor-donate": ({ id }) => donationForm(id),
    "donor-delete": async ({ id }) => {
      const d = byId(state.donors, id);
      if (!(await confirmDialog({ title: "Delete donor", message: `Delete <b>${esc(d.donorName)}</b>? This cannot be undone.`, confirmLabel: "Delete donor", danger: true }))) return;
      await api("/donors/" + id, { method: "DELETE" });
      toast("Donor deleted"); render();
    },
    "donation-add": () => donationForm(),
    "unit-discard": async ({ id, group }) => {
      if (!(await confirmDialog({ title: "Discard units", message: `Remove this <b>${esc(group)}</b> batch from available stock? Use this for damaged or recalled blood.`, confirmLabel: "Discard", danger: true }))) return;
      await api(`/inventory/${id}/discard`, { method: "PATCH" });
      toast("Units discarded"); render();
    },
    "hospital-add": () => hospitalForm(),
    "hospital-edit": ({ id }) => hospitalForm(byId(state.hospitals, id)),
    "hospital-delete": async ({ id }) => {
      const h = byId(state.hospitals, id);
      if (!(await confirmDialog({ title: "Delete hospital", message: `Delete <b>${esc(h.hospitalName)}</b>?`, confirmLabel: "Delete hospital", danger: true }))) return;
      await api("/hospitals/" + id, { method: "DELETE" });
      toast("Hospital deleted"); render();
    },
    "request-add": () => requestForm(),
    "req-tab": ({ tab }) => { filters.requests.status = tab; drawRequests(); },
    "req-approve": async ({ id }) => { await api(`/requests/${id}/status`, { method: "PATCH", body: { status: "Approved" } }); toast("Request approved"); render(); },
    "req-reject": async ({ id }) => {
      const r = byId(requestCache, id);
      if (!(await confirmDialog({ title: "Reject request", message: `Reject the request from <b>${esc(r.hospital?.hospitalName || "this hospital")}</b> for ${plural(r.quantity, "unit")} of ${esc(r.bloodGroup)}?`, confirmLabel: "Reject request", danger: true }))) return;
      await api(`/requests/${id}/status`, { method: "PATCH", body: { status: "Rejected" } });
      toast("Request rejected"); render();
    },
    "req-fulfill": async ({ id }) => {
      const r = byId(requestCache, id);
      if (!(await confirmDialog({
        title: "Fulfil request",
        message: `Issue <b>${plural(r.quantity, "unit")} of ${esc(r.bloodGroup)}</b> to ${esc(r.hospital?.hospitalName || "the hospital")}? Matching stock is used first, then other compatible groups, earliest expiry first.`,
        confirmLabel: "Fulfil request",
      }))) return;
      const res = await api(`/requests/${id}/fulfill`, { method: "POST", body: {} });
      const parts = (res.distribution?.breakdown || []).map((b) => `${b.quantity} × ${b.bloodGroup}`).join(", ");
      toast(`Request fulfilled${parts ? ": " + parts : ""}`); render();
    },
  };

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || !ACTIONS[el.dataset.action]) return;
    e.preventDefault();
    try { await ACTIONS[el.dataset.action]({ ...el.dataset }); }
    catch (err) { toast(err.message, "error"); }
  });

  /* ------------------------------------------------------------------ *
   * Navigation and shell
   * ------------------------------------------------------------------ */
  function buildNav() {
    $("#nav").innerHTML = Object.entries(PAGES).map(([key, p]) =>
      `<a class="nav-item" href="#${key}" data-page="${key}">${icon(p.icon)}<span>${NAV_LABELS[key]}</span>${key === "requests" ? '<span class="nav-count" hidden></span>' : ""}</a>`).join("");
    $('[data-action="logout"]').innerHTML = `${icon("logout")}<span>Sign out</span>`;
    $('[data-action="menu"]').innerHTML = icon("menu");
  }

  function toggleMenu(force) {
    const open = force ?? !$("#sidebar").classList.contains("open");
    $("#sidebar").classList.toggle("open", open);
    $("#scrim").classList.toggle("open", open);
  }
  $("#scrim").addEventListener("click", () => toggleMenu(false));

  async function render() {
    const page = PAGES[state.page] || PAGES.dashboard;
    const mine = ++renderToken;
    $("#pageTitle").textContent = page.title;
    document.title = `${page.title} | BloodCare`;
    $$(".nav-item").forEach((a) => {
      const active = a.dataset.page === state.page;
      a.classList.toggle("active", active);
      active ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    });
    if (!$("#content").firstElementChild || $("#content").dataset.page !== state.page) {
      $("#content").innerHTML = loadingView();
      setHeader("");
    }
    $("#content").dataset.page = state.page;
    try {
      await page.render();
    } catch (err) {
      if (mine !== renderToken) return;
      $("#content").innerHTML = `<div class="card">${emptyState("This page could not load", err.message, '<button class="btn" data-action="reload">Try again</button>')}</div>`;
    }
  }
  ACTIONS.reload = () => render();

  function route() {
    const key = location.hash.replace("#", "");
    state.page = PAGES[key] ? key : "dashboard";
    toggleMenu(false);
    $("#content").dataset.page = "";
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", () => { if (session.token) route(); });

  /* ------------------------------------------------------------------ *
   * Sign in / out
   * ------------------------------------------------------------------ */
  function showApp(user) {
    state.user = user;
    $("#login").classList.add("hidden");
    $("#app").classList.remove("hidden");
    $("#whoName").textContent = user.username;
    $("#avatar").textContent = user.username.charAt(0);
    route();
  }

  function showLogin(message) {
    $("#app").classList.add("hidden");
    $("#login").classList.remove("hidden");
    const box = $("#loginError");
    box.textContent = message || "";
    box.hidden = !message;
    $("#loginBtn").disabled = false;
    $("#loginForm input[name=password]").value = "";
    $("#loginForm input[name=username]").focus();
  }

  function signOut(message) {
    session.token = null;
    state.user = null;
    document.title = "Sign in | BloodCare";
    $$(".overlay").forEach((o) => o.remove());
    showLogin(message);
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const username = form.username.value.trim(), password = form.password.value;
    if (!username || !password) { showLogin("Enter your username and password."); return; }
    const btn = $("#loginBtn");
    btn.disabled = true; btn.textContent = "Signing in…";
    try {
      const res = await api("/auth/login", { method: "POST", body: { username, password } });
      session.token = res.token;
      location.hash = "#dashboard";
      showApp(res.user);
    } catch (err) {
      showLogin(err.message);
    } finally {
      btn.textContent = "Sign in"; btn.disabled = false;
    }
  });

  async function boot() {
    buildNav();
    if (!session.token) return showLogin();
    try {
      const { user } = await api("/auth/me");
      showApp(user);
    } catch {
      if (session.token) { session.token = null; showLogin(); }
    }
  }
  boot();
})();
