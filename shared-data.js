/* Shared local demo data for the Alexo app and admin platform.
   Note: this is client-side demo storage (localStorage), not server-side auth. */
(() => {
  const ADMIN_EMAIL = "jonasaake@gmail.com";
  const SESSION_KEY = "alexo_session_v1";
  const SESSION_EMAIL_KEY = "alexo_session_email_v1";
  const FIRMS_KEY = "alexo_firms_v1";

  const DEFAULT_FIRMS = [
    {
      id: "nordmann-advokater-as",
      name: "NORDMANN ADVOKATER AS",
      orgNumber: "923 418 705",
      contactName: "Kari Nordmann",
      contactEmail: "kari@nordmannadvokater.no",
      city: "Oslo",
      status: "Aktiv",
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 30,
    },
  ];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function getFirms() {
    try {
      const raw = localStorage.getItem(FIRMS_KEY);
      if (!raw) {
        localStorage.setItem(FIRMS_KEY, JSON.stringify(DEFAULT_FIRMS));
        return [...DEFAULT_FIRMS];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [...DEFAULT_FIRMS];
    } catch {
      return [...DEFAULT_FIRMS];
    }
  }

  function saveFirms(firms) {
    localStorage.setItem(FIRMS_KEY, JSON.stringify(firms));
  }

  function addFirm(firm) {
    const firms = getFirms();
    const existing = firms.find((f) => f.name.trim().toLowerCase() === firm.name.trim().toLowerCase());
    if (existing) return { error: "Et advokatfirma med dette navnet finnes allerede." };
    const created = {
      id: uid(),
      name: firm.name.trim(),
      orgNumber: (firm.orgNumber || "").trim(),
      contactName: (firm.contactName || "").trim(),
      contactEmail: (firm.contactEmail || "").trim(),
      city: (firm.city || "").trim(),
      status: firm.status || "Aktiv",
      createdAt: Date.now(),
    };
    firms.push(created);
    saveFirms(firms);
    return { firm: created };
  }

  function updateFirm(id, patch) {
    const firms = getFirms();
    const index = firms.findIndex((f) => f.id === id);
    if (index === -1) return { error: "Firmaet ble ikke funnet." };
    const duplicate = firms.find(
      (f) => f.id !== id && f.name.trim().toLowerCase() === (patch.name || "").trim().toLowerCase()
    );
    if (duplicate) return { error: "Et advokatfirma med dette navnet finnes allerede." };
    firms[index] = { ...firms[index], ...patch };
    saveFirms(firms);
    return { firm: firms[index] };
  }

  function deleteFirm(id) {
    const firms = getFirms().filter((f) => f.id !== id);
    saveFirms(firms);
  }

  function isAdmin(email) {
    return (email || "").trim().toLowerCase() === ADMIN_EMAIL;
  }

  function getSessionEmail() {
    return localStorage.getItem(SESSION_EMAIL_KEY) || "";
  }

  function setSession(email) {
    localStorage.setItem(SESSION_KEY, "1");
    localStorage.setItem(SESSION_EMAIL_KEY, (email || "").trim().toLowerCase());
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_EMAIL_KEY);
  }

  window.AlexoShared = {
    ADMIN_EMAIL,
    getFirms,
    addFirm,
    updateFirm,
    deleteFirm,
    isAdmin,
    getSessionEmail,
    setSession,
    clearSession,
  };
})();
