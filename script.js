(() => {
  const STORAGE_KEY = "alexo_app_v1";
  const SESSION_KEY = "alexo_session_v1";

  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const defaultState = () => ({
    user: { name: "", email: "", firm: "" },
    clients: [],
    drafts: [],
    onboarding: { firm: false, client: false, draft: false },
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...defaultState(),
        ...parsed,
        user: { ...defaultState().user, ...(parsed.user || {}) },
        onboarding: { ...defaultState().onboarding, ...(parsed.onboarding || {}) },
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
        drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function hasSession() {
    return localStorage.getItem(SESSION_KEY) === "1";
  }
  function setSession(on) {
    if (on) localStorage.setItem(SESSION_KEY, "1");
    else localStorage.removeItem(SESSION_KEY);
  }

  let state = loadState();
  let activePage = "home";
  let activeDraftId = null;

  /* ---------- helpers ---------- */
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function firstName(nameOrEmail) {
    const source = (nameOrEmail || "").trim();
    if (!source) return "der";
    if (source.includes("@")) {
      const local = source.split("@")[0].split(/[._-]/)[0];
      return local ? local.charAt(0).toUpperCase() + local.slice(1) : "der";
    }
    return source.split(/\s+/)[0];
  }

  function initials(name, email) {
    const n = (name || "").trim();
    if (n) {
      const parts = n.split(/\s+/).filter(Boolean);
      return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase() || "A";
    }
    const e = (email || "").trim();
    return e ? e.slice(0, 2).toUpperCase() : "A";
  }

  function formatDate(ts) {
    try {
      return new Date(ts).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
    } catch {
      return "";
    }
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 10) return "God morgen";
    if (h < 17) return "God dag";
    return "God kveld";
  }

  function showSnackbar(message) {
    const el = $("snackbar");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(showSnackbar._t);
    showSnackbar._t = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function openDialog(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove("hidden");
    // focus first input/button
    requestAnimationFrame(() => {
      const focusable = el.querySelector('input:not([type="hidden"]), textarea, button.button.filled, button');
      if (focusable) focusable.focus();
    });
  }

  function closeDialog(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add("hidden");
  }

  function closeAllDialogs() {
    $$(".dialog-backdrop").forEach((d) => d.classList.add("hidden"));
  }
  /* ---------- render ---------- */
  function render() {
    const name = state.user.name || firstName(state.user.email);
    const firm = state.user.firm || "Ditt firma";

    $("welcome-name").textContent = firstName(state.user.name || state.user.email);
    $("page-title").textContent = activePage === "home" ? `${greeting()}, ${firstName(state.user.name || state.user.email)}` : pageTitle(activePage);
    $("page-overline").textContent = activePage === "home" ? "Arbeidsområde" : "Alexo";
    $("workspace-name").textContent = firm;
    $("avatar-initials").textContent = initials(state.user.name, state.user.email);

    $("settings-name").textContent = state.user.name || "Ikke satt";
    $("settings-email").textContent = state.user.email || "–";
    $("settings-firm").textContent = state.user.firm || "Ikke satt opp ennå";

    const adminEmail = AlexoShared.getSessionEmail() || state.user.email;
    const isAdmin = AlexoShared.isAdmin(adminEmail);
    $("nav-admin").classList.toggle("hidden", !isAdmin);
    $("settings-admin-group").classList.toggle("hidden", !isAdmin);

    const firms = AlexoShared.getFirms();
    $("settings-firms").innerHTML = firms.length
      ? [...firms].sort((a, b) => a.name.localeCompare(b.name, "nb")).map((f) => `
          <div class="setting-row">
            <div class="setting-meta">
              <span class="setting-value">${escapeHtml(f.name)}</span>
              <span class="settings-firm-meta">
                ${f.orgNumber ? `<span class="setting-label">Org.nr ${escapeHtml(f.orgNumber)}</span>` : ""}
                ${f.city ? `<span class="setting-label">${escapeHtml(f.city)}</span>` : ""}
                <span class="settings-firm-status">${escapeHtml(f.status || "Aktiv")}</span>
              </span>
            </div>
          </div>`).join("")
      : `<div class="setting-row"><span class="setting-value">Ingen advokatfirmaer registrert ennå</span></div>`;

    // onboarding
    const steps = ["firm", "client", "draft"];
    const doneCount = steps.filter((s) => state.onboarding[s]).length;
    $("progress-pill").textContent = `${doneCount} av ${steps.length}`;
    $("progress-bar").style.width = `${(doneCount / steps.length) * 100}%`;
    steps.forEach((step) => {
      const row = document.querySelector(`.check-item[data-step="${step}"]`);
      if (!row) return;
      const done = !!state.onboarding[step];
      row.classList.toggle("done", done);
      const icon = row.querySelector(".check-circle .material-symbols-outlined");
      if (icon) icon.textContent = done ? "check_circle" : iconDefault(step);
    });

    renderDrafts();
    renderClients();
    renderNav();
    renderPage();
  }

  function iconDefault(step) {
    return { firm: "apartment", client: "person_add", draft: "edit_note" }[step] || "circle";
  }

  function pageTitle(page) {
    return { home: "Hjem", drafts: "Utkast", clients: "Klienter", settings: "Innstillinger" }[page] || "Alexo";
  }

  function renderNav() {
    $$(".nav-item[data-page]").forEach((btn) => {
      const isActive = btn.dataset.page === activePage;
      btn.classList.toggle("active", isActive);
      if (isActive) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  function renderPage() {
    ["home", "drafts", "clients", "settings"].forEach((p) => {
      const el = $(`page-${p}`);
      if (el) el.classList.toggle("hidden", p !== activePage);
    });
  }

  function renderDrafts() {
    const drafts = [...state.drafts].sort((a, b) => b.createdAt - a.createdAt);
    const emptyHome = $("drafts-empty");
    const emptyPage = $("drafts-page-empty");
    const listHome = $("draft-list");
    const listFull = $("draft-list-full");

    const has = drafts.length > 0;
    emptyHome.classList.toggle("hidden", has);
    emptyPage.classList.toggle("hidden", has);
    listHome.classList.toggle("hidden", !has);
    listFull.classList.toggle("hidden", !has);

    const html = drafts.map((d) => draftCardHtml(d)).join("");
    listHome.innerHTML = drafts.slice(0, 3).map((d) => draftCardHtml(d)).join("");
    listFull.innerHTML = html;
  }

  function draftCardHtml(d) {
    const meta = [d.client, formatDate(d.createdAt)].filter(Boolean).join(" · ");
    return `
      <button class="list-card" data-open-draft="${escapeHtml(d.id)}">
        <div class="list-card-icon"><span class="material-symbols-outlined" aria-hidden="true">description</span></div>
        <div class="list-card-body">
          <div class="list-card-title">${escapeHtml(d.subject || "Uten emne")}</div>
          <div class="list-card-meta">${escapeHtml(meta || "Utkast")}</div>
        </div>
        <span class="list-card-badge">Utkast</span>
      </button>`;
  }

  function renderClients() {
    const clients = [...state.clients].sort((a, b) => a.name.localeCompare(b.name, "nb"));
    const empty = $("clients-empty");
    const list = $("client-list");
    const has = clients.length > 0;
    empty.classList.toggle("hidden", has);
    list.classList.toggle("hidden", !has);
    list.innerHTML = clients.map((c) => {
      const meta = c.email || "Ingen e-post registrert";
      const ini = initials(c.name, c.email);
      return `
        <div class="list-card" role="listitem">
          <div class="list-card-icon" aria-hidden="true"><span style="font-weight:700;font-size:0.82rem;">${escapeHtml(ini)}</span></div>
          <div class="list-card-body">
            <div class="list-card-title">${escapeHtml(c.name)}</div>
            <div class="list-card-meta">${escapeHtml(meta)}</div>
          </div>
        </div>`;
    }).join("");
  }
  /* ---------- navigation / views ---------- */
  function showApp() {
    $("view-login").classList.add("hidden");
    $("view-app").classList.remove("hidden");
    render();
  }

  function showLogin() {
    $("view-app").classList.add("hidden");
    $("view-login").classList.remove("hidden");
    closeAllDialogs();
  }

  function goToPage(page) {
    activePage = page;
    render();
    closeMobileNav();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openMobileNav() {
    const rail = document.querySelector(".nav-rail");
    rail.classList.add("open");
    $("nav-scrim").classList.remove("hidden");
    $("mobile-menu-btn").setAttribute("aria-expanded", "true");
  }
  function closeMobileNav() {
    const rail = document.querySelector(".nav-rail");
    rail.classList.remove("open");
    $("nav-scrim").classList.add("hidden");
    $("mobile-menu-btn").setAttribute("aria-expanded", "false");
  }

  /* ---------- auth (demo/local) ---------- */
  function handleLoginSubmit(e) {
    e.preventDefault();
    const email = $("email").value.trim();
    const password = $("password").value;
    const emailErr = $("email-error");
    const passErr = $("password-error");
    const status = $("form-status");
    emailErr.textContent = "";
    passErr.textContent = "";
    status.textContent = "";
    status.className = "form-status";

    let ok = true;
    if (!email) {
      emailErr.textContent = "Skriv inn e-postadressen din.";
      $("email").closest(".field").classList.add("has-error");
      ok = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailErr.textContent = "Skriv inn en gyldig e-postadresse.";
      $("email").closest(".field").classList.add("has-error");
      ok = false;
    } else {
      $("email").closest(".field").classList.remove("has-error");
    }
    if (!password) {
      passErr.textContent = "Skriv inn passordet ditt.";
      $("password").closest(".field").classList.add("has-error");
      ok = false;
    } else {
      $("password").closest(".field").classList.remove("has-error");
    }
    if (!ok) return;

    // Demo/local "login": no real auth yet. Store identity locally and enter app.
    state.user.email = email;
    if (!state.user.name) {
      state.user.name = ""; // keep unset; greeting uses email
    }
    saveState();
    setSession(true);
    AlexoShared.setSession(email);
    showApp();
    showSnackbar(
      AlexoShared.isAdmin(email)
        ? "Velkommen, admin. Du har tilgang til adminplattformen."
        : "Innlogging er ikke koblet til ennå – du er i demomodus."
    );
  }

  const DEMO_USER = {
    name: "Kari Nordmann",
    email: "kari@nordmannadvokater.no",
    firm: "NORDMANN ADVOKATER AS",
  };

  function enterDemo() {
    state.user = { ...state.user, ...DEMO_USER };
    state.onboarding.firm = true;
    if (state.clients.length === 0) {
      state.clients.push({
        id: uid(),
        name: "Ola Nordmann",
        email: "ola@kystbygg.no",
        createdAt: Date.now(),
      });
      state.onboarding.client = true;
    }
    if (state.drafts.length === 0) {
      state.drafts.push(makeSampleDraft());
      state.onboarding.draft = true;
    }
    saveState();
    setSession(true);
    AlexoShared.setSession(state.user.email);
    showApp();
    showSnackbar("Du ser nå en demo av Alexo som NORDMANN ADVOKATER AS.");
  }

  function logout() {
    setSession(false);
    AlexoShared.clearSession();
    showLogin();
    showSnackbar("Du er logget ut.");
  }

  function makeSampleDraft() {
    const subject = "Svar på spørsmål om kontrakt";
    const client = "Ola Nordmann";
    const context = "Klienten ønsker avklaring om oppsigelsestid i en leverandøravtale.";
    return {
      id: uid(),
      subject,
      client,
      context,
      body: buildDraftBody({ subject, client, context }),
      createdAt: Date.now() - 1000 * 60 * 45,
      status: "Utkast",
    };
  }
  /* ---------- draft generation (mock) ---------- */
  function buildDraftBody({ subject, client, context }) {
    const recipient = client ? `Hei ${client.split(/\s+/)[0]}` : "Hei";
    const subjectLine = subject ? `Viser til ${subject.toLowerCase()}.` : "Viser til henvendelsen din.";
    const contextLine = context && context.trim()
      ? `\n\nUt fra det du har beskrevet, forstår vi følgende: ${context.trim()}`
      : "";

    return `${recipient},

Takk for henvendelsen. ${subjectLine}${contextLine}

Vi anbefaler at vi gjennomgår saken nærmere for å sikre at vi gir deg en presis vurdering basert på de konkrete omstendighetene og gjeldende regelverk. Dersom du kan dele relevante dokumenter eller ytterligere detaljer, kan vi gi et mer konkret svar.

Foreløpig vurdering:
- Vi ser nærmere på problemstillingen og hvilke momenter som er mest relevante.
- Vi legger vekt på å gi deg et tydelig og praktisk grunnlag for videre beslutninger.
- Endelig anbefaling bør gis etter at fakta og dokumentasjon er gjennomgått.

Gi gjerne beskjed om du ønsker at vi går videre med dette, så avklarer vi neste steg.

Med vennlig hilsen
${state.user.name || "[Ditt navn]"}
${state.user.firm || "[Firma]"} `;
  }

  function openNewDraftDialog() {
    $("draft-form").reset();
    // Prefill client if there's only one
    if (state.clients.length === 1 && !$("draft-client").value) {
      $("draft-client").value = state.clients[0].name;
    }
    openDialog("dialog-draft");
  }

  function handleDraftSubmit(e) {
    e.preventDefault();
    const subject = $("draft-subject").value.trim();
    const client = $("draft-client").value.trim();
    const context = $("draft-context").value.trim();
    if (!subject) {
      $("draft-subject").focus();
      return;
    }
    const draft = {
      id: uid(),
      subject,
      client,
      context,
      body: buildDraftBody({ subject, client, context }),
      createdAt: Date.now(),
      status: "Utkast",
    };
    state.drafts.unshift(draft);
    state.onboarding.draft = true;
    saveState();
    closeDialog("dialog-draft");
    render();
    openDraftView(draft.id);
    showSnackbar("Utkastet er laget. Husk å gjennomgå det før utsending.");
  }

  function openDraftView(id) {
    const draft = state.drafts.find((d) => d.id === id);
    if (!draft) return;
    activeDraftId = id;
    $("dialog-view-draft-title").textContent = draft.subject || "Utkast";
    const meta = [draft.client, formatDate(draft.createdAt)].filter(Boolean).join(" · ");
    $("view-draft-meta").textContent = meta || "Ingen klient valgt";
    $("view-draft-body").textContent = draft.body;
    openDialog("dialog-view-draft");
  }

  function deleteActiveDraft() {
    if (!activeDraftId) return;
    const draft = state.drafts.find((d) => d.id === activeDraftId);
    if (!draft) return;
    if (!confirm(`Slette utkastet «${draft.subject}»?`)) return;
    state.drafts = state.drafts.filter((d) => d.id !== activeDraftId);
    // keep onboarding.draft true if they already did it
    saveState();
    closeDialog("dialog-view-draft");
    activeDraftId = null;
    render();
    showSnackbar("Utkastet ble slettet.");
  }

  async function copyActiveDraft() {
    const draft = state.drafts.find((d) => d.id === activeDraftId);
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.body);
      showSnackbar("Utkastet er kopiert.");
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = draft.body;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showSnackbar("Utkastet er kopiert.");
    }
  }
  /* ---------- clients ---------- */
  function openClientDialog() {
    $("client-form").reset();
    openDialog("dialog-client");
  }

  function handleClientSubmit(e) {
    e.preventDefault();
    const name = $("client-name").value.trim();
    const email = $("client-email").value.trim();
    if (!name) {
      $("client-name").focus();
      return;
    }
    state.clients.push({ id: uid(), name, email, createdAt: Date.now() });
    state.onboarding.client = true;
    saveState();
    closeDialog("dialog-client");
    render();
    showSnackbar(`${name} ble lagt til.`);
  }

  /* ---------- firm/profile ---------- */
  function openFirmDialog() {
    $("firm-name").value = state.user.firm || "";
    $("user-name").value = state.user.name || "";
    openDialog("dialog-firm");
  }

  function handleFirmSubmit(e) {
    e.preventDefault();
    const firm = $("firm-name").value.trim();
    const name = $("user-name").value.trim();
    if (!firm || !name) return;
    state.user.firm = firm;
    state.user.name = name;
    state.onboarding.firm = true;
    saveState();
    closeDialog("dialog-firm");
    render();
    showSnackbar("Arbeidsområdet er oppdatert.");
  }

  /* ---------- wiring ---------- */
  function bind() {
    // Login
    $("login-form").addEventListener("submit", handleLoginSubmit);
    $("demo-btn").addEventListener("click", enterDemo);
    $("forgot-btn").addEventListener("click", () => {
      showSnackbar("Innlogging er ikke koblet til ennå. Kontakt kontakt@alexo.no for hjelp.");
    });

    // Password toggle
    $("toggle-password").addEventListener("click", () => {
      const input = $("password");
      const icon = $("toggle-password-icon");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      icon.textContent = show ? "visibility_off" : "visibility";
      $("toggle-password").setAttribute("aria-label", show ? "Skjul passord" : "Vis passord");
      $("toggle-password").setAttribute("aria-pressed", String(show));
    });

    // Keep password field padding for trailing icon
    $("password").classList.add("has-trailing");

    // Nav
    $$(".nav-item[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => goToPage(btn.dataset.page));
    });
    $("logout-btn").addEventListener("click", logout);
    $("mobile-menu-btn").addEventListener("click", openMobileNav);
    $("nav-scrim").addEventListener("click", closeMobileNav);

    // Top actions
    $("new-draft-btn").addEventListener("click", openNewDraftDialog);
    $("avatar-btn").addEventListener("click", () => goToPage("settings"));

    // Data actions
    document.addEventListener("click", (e) => {
      const actionEl = e.target.closest("[data-action]");
      if (actionEl) {
        const action = actionEl.dataset.action;
        if (action === "new-draft") openNewDraftDialog();
        if (action === "add-client") openClientDialog();
        if (action === "setup-firm" || action === "edit-profile") openFirmDialog();
      }

      const draftOpen = e.target.closest("[data-open-draft]");
      if (draftOpen) {
        openDraftView(draftOpen.dataset.openDraft);
      }

      const closeBtn = e.target.closest("[data-close-dialog]");
      if (closeBtn) closeDialog(closeBtn.dataset.closeDialog);
    });

    // Dialog backdrops
    $$(".dialog-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });

    // Escape closes dialogs / mobile nav
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeAllDialogs();
        closeMobileNav();
      }
    });

    // Forms
    $("draft-form").addEventListener("submit", handleDraftSubmit);
    $("client-form").addEventListener("submit", handleClientSubmit);
    $("firm-form").addEventListener("submit", handleFirmSubmit);
    $("delete-draft-btn").addEventListener("click", deleteActiveDraft);
    $("copy-draft-btn").addEventListener("click", copyActiveDraft);
  }

  function init() {
    bind();
    if (hasSession()) {
      showApp();
    } else {
      showLogin();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
