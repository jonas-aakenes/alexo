(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const shared = window.AlexoShared;
  const ADMIN_EMAIL = shared.ADMIN_EMAIL;
  const STATUS_CLASS = { "Aktiv": "aktiv", "Prøveperiode": "proveperiode", "Inaktiv": "inaktiv" };

  let editingId = null;
  let searchTerm = "";

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showSnackbar(message) {
    const el = $("admin-snackbar");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(showSnackbar._t);
    showSnackbar._t = setTimeout(() => el.classList.add("hidden"), 3400);
  }

  function setError(fieldId, message) {
    const input = $(fieldId);
    const errorEl = $(`${fieldId}-error`);
    if (errorEl) errorEl.textContent = message;
    const field = input?.closest(".field");
    if (field) field.classList.toggle("has-error", !!message);
  }

  function clearFormErrors(prefix) {
    ["name", "org", "email"].forEach((part) => setError(`${prefix}-${part}`, ""));
    const status = $("admin-form-status");
    if (status) { status.textContent = ""; status.className = "form-status"; }
  }

  function openDialog() {
    $("firm-dialog").classList.remove("hidden");
    requestAnimationFrame(() => $("firm-name").focus());
  }

  function closeDialog() {
    $("firm-dialog").classList.add("hidden");
    editingId = null;
  }

  /* ---------- auth gate (client-side demo) ---------- */
  function showDashboard(email) {
    $("admin-login").classList.add("hidden");
    $("admin-dashboard").classList.remove("hidden");
    $("admin-email-chip").textContent = email || ADMIN_EMAIL;
    render();
  }

  function showLogin() {
    $("admin-dashboard").classList.add("hidden");
    $("admin-login").classList.remove("hidden");
    closeDialog();
    $("admin-login-form").reset();
  }

  function handleLogin(e) {
    e.preventDefault();
    clearFormErrors("admin");
    const email = $("admin-email").value.trim().toLowerCase();
    const password = $("admin-password").value;
    let ok = true;
    if (!email) {
      setError("admin-email", "Skriv inn e-postadressen din.");
      ok = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("admin-email", "Skriv inn en gyldig e-postadresse.");
      ok = false;
    }
    if (!password) {
      setError("admin-password", "Skriv inn passordet ditt.");
      ok = false;
    }
    if (!ok) return;

    if (!shared.isAdmin(email)) {
      const status = $("admin-form-status");
      status.textContent = "Denne e-postadressen har ikke admin-tilgang. Kun jonasaake@gmail.com er administratør.";
      status.className = "form-status error";
      return;
    }

    // Demo/local login: real server-side authentication is not connected yet.
    shared.setSession(email);
    showDashboard(email);
    showSnackbar("Du er logget inn på adminplattformen.");
  }

  function logout() {
    shared.clearSession();
    showLogin();
    showSnackbar("Du er logget ut av adminplattformen.");
  }

  /* ---------- render firms ---------- */
  function render() {
    const firms = shared.getFirms();
    const total = firms.length;
    const active = firms.filter((f) => f.status === "Aktiv").length;
    $("kpi-total").textContent = String(total);
    $("kpi-active").textContent = String(active);
    $("kpi-inactive").textContent = String(total - active);

    const term = searchTerm.trim().toLowerCase();
    const filtered = firms
      .filter((f) => !term || [f.name, f.orgNumber, f.contactName, f.contactEmail, f.city, f.status]
        .some((val) => (val || "").toLowerCase().includes(term)))
      .sort((a, b) => a.name.localeCompare(b.name, "nb"));

    const hasFirms = total > 0;
    const hasMatches = filtered.length > 0;
    const empty = $("admin-empty");
    const wrap = $("admin-firms-wrap");
    empty.classList.toggle("hidden", hasMatches);
    wrap.classList.toggle("hidden", !hasMatches);

    if (!hasFirms) {
      $("admin-empty-title").textContent = "Ingen advokatfirmaer ennå";
      $("admin-empty-text").textContent = "Legg til det første advokatfirmaet for å gi dem tilgang til Alexo.";
      $("admin-empty-action").classList.remove("hidden");
    } else if (!hasMatches) {
      $("admin-empty-title").textContent = "Ingen treff";
      $("admin-empty-text").textContent = `Ingen advokatfirmaer matcher «${searchTerm.trim()}».`;
      $("admin-empty-action").classList.add("hidden");
    }

    $("admin-firms-body").innerHTML = filtered.map((f) => {
      const status = f.status || "Aktiv";
      const statusClass = STATUS_CLASS[status] || "inaktiv";
      return `
        <tr>
          <td data-label="Advokatfirma">
            <span class="firm-name-cell">${escapeHtml(f.name)}</span>
            ${f.contactEmail ? `<span class="firm-sub-cell">${escapeHtml(f.contactEmail)}</span>` : ""}
          </td>
          <td data-label="Org.nr">${escapeHtml(f.orgNumber || "–")}</td>
          <td data-label="Kontaktperson">${escapeHtml(f.contactName || "–")}</td>
          <td data-label="Sted">${escapeHtml(f.city || "–")}</td>
          <td data-label="Status"><span class="status-pill ${statusClass}">${escapeHtml(status)}</span></td>
          <td data-label="Handlinger" class="col-actions">
            <div class="table-actions">
              <button class="icon-button" data-edit-firm="${escapeHtml(f.id)}" aria-label="Rediger ${escapeHtml(f.name)}" title="Rediger">
                <span class="material-symbols-outlined" aria-hidden="true">edit</span>
              </button>
              <button class="icon-button danger" data-delete-firm="${escapeHtml(f.id)}" aria-label="Slett ${escapeHtml(f.name)}" title="Slett">
                <span class="material-symbols-outlined" aria-hidden="true">delete</span>
              </button>
            </div>
          </td>
        </tr>`;
    }).join("");
  }

  function openFirmDialog(firm) {
    editingId = firm ? firm.id : null;
    $("firm-form").reset();
    clearFormErrors("firm");
    $("firm-dialog-title").textContent = firm ? "Rediger advokatfirma" : "Legg til advokatfirma";
    $("firm-submit-btn").textContent = firm ? "Lagre endringer" : "Lagre advokatfirma";
    if (firm) {
      $("firm-name").value = firm.name || "";
      $("firm-org").value = firm.orgNumber || "";
      $("firm-contact").value = firm.contactName || "";
      $("firm-email").value = firm.contactEmail || "";
      $("firm-city").value = firm.city || "";
      $("firm-status").value = firm.status || "Aktiv";
    }
    openDialog();
  }

  function handleFirmSubmit(e) {
    e.preventDefault();
    clearFormErrors("firm");
    const payload = {
      name: $("firm-name").value.trim(),
      orgNumber: $("firm-org").value.trim(),
      contactName: $("firm-contact").value.trim(),
      contactEmail: $("firm-email").value.trim(),
      city: $("firm-city").value.trim(),
      status: $("firm-status").value,
    };

    let ok = true;
    if (!payload.name) {
      setError("firm-name", "Skriv inn firmanavnet.");
      ok = false;
    }
    const digits = payload.orgNumber.replace(/\s+/g, "");
    if (payload.orgNumber && (!/^\d{9}$/.test(digits))) {
      setError("firm-org", "Organisasjonsnummer må bestå av 9 siffer.");
      ok = false;
    }
    if (payload.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contactEmail)) {
      setError("firm-email", "Skriv inn en gyldig e-postadresse.");
      ok = false;
    }
    if (!ok) return;
    payload.orgNumber = digits ? digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim() : "";

    const result = editingId ? shared.updateFirm(editingId, payload) : shared.addFirm(payload);
    if (result.error) {
      setError("firm-name", result.error);
      return;
    }
    closeDialog();
    render();
    showSnackbar(editingId ? "Advokatfirmaet ble oppdatert." : `${result.firm.name} ble lagt til.`);
    editingId = null;
  }

  function handleDeleteFirm(id) {
    const firm = shared.getFirms().find((f) => f.id === id);
    if (!firm) return;
    if (!confirm(`Slette «${firm.name}» fra listen over advokatfirmaer?`)) return;
    shared.deleteFirm(id);
    render();
    showSnackbar(`${firm.name} ble slettet.`);
  }

  /* ---------- nav ---------- */
  function goToAdminPage(page) {
    ["firms", "access"].forEach((p) => $("admin-page-" + p).classList.toggle("hidden", p !== page));
    $$("[data-admin-page]").forEach((btn) => {
      const active = btn.dataset.adminPage === page;
      btn.classList.toggle("active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    $("admin-page-title").textContent = page === "firms" ? "Advokatfirmaer" : "Tilgang";
    closeMobileNav();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openMobileNav() {
    document.querySelector("#admin-dashboard .nav-rail").classList.add("open");
    $("admin-nav-scrim").classList.remove("hidden");
    $("admin-mobile-menu-btn").setAttribute("aria-expanded", "true");
  }
  function closeMobileNav() {
    document.querySelector("#admin-dashboard .nav-rail").classList.remove("open");
    $("admin-nav-scrim").classList.add("hidden");
    $("admin-mobile-menu-btn").setAttribute("aria-expanded", "false");
  }

  /* ---------- wiring ---------- */
  function bind() {
    $("admin-login-form").addEventListener("submit", handleLogin);
    $("admin-toggle-password").addEventListener("click", () => {
      const input = $("admin-password");
      const icon = $("admin-toggle-password-icon");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      icon.textContent = show ? "visibility_off" : "visibility";
      $("admin-toggle-password").setAttribute("aria-label", show ? "Skjul passord" : "Vis passord");
      $("admin-toggle-password").setAttribute("aria-pressed", String(show));
    });
    $("admin-forgot-btn").addEventListener("click", () => {
      showSnackbar("Kontakt jonasaake@gmail.com for tilbakestilling av passord.");
    });

    $("admin-logout-btn").addEventListener("click", logout);
    $("admin-mobile-menu-btn").addEventListener("click", openMobileNav);
    $("admin-nav-scrim").addEventListener("click", closeMobileNav);
    $$("[data-admin-page]").forEach((btn) => btn.addEventListener("click", () => goToAdminPage(btn.dataset.adminPage)));

    $("admin-new-firm-btn").addEventListener("click", () => openFirmDialog(null));
    $("admin-add-firm-btn").addEventListener("click", () => openFirmDialog(null));
    $("admin-empty-action").addEventListener("click", () => openFirmDialog(null));
    $("firm-form").addEventListener("submit", handleFirmSubmit);
    $("admin-search").addEventListener("input", (e) => {
      searchTerm = e.target.value;
      render();
    });

    $("firm-dialog").addEventListener("click", (e) => {
      if (e.target === $("firm-dialog")) closeDialog();
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-firm-dialog]")) closeDialog();
      const edit = e.target.closest("[data-edit-firm]");
      if (edit) {
        const firm = shared.getFirms().find((f) => f.id === edit.dataset.editFirm);
        if (firm) openFirmDialog(firm);
      }
      const del = e.target.closest("[data-delete-firm]");
      if (del) handleDeleteFirm(del.dataset.deleteFirm);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDialog();
        closeMobileNav();
      }
    });
  }

  function init() {
    bind();
    const email = shared.getSessionEmail();
    if (shared.isAdmin(email)) showDashboard(email);
    else showLogin();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
