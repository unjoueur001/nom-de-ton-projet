(() => {
  "use strict";

  const IS_BOT = /bot|crawler|spider|googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|lighthouse|pagespeed|headlesschrome|facebookexternalhit|twitterbot|discordbot/i.test(navigator.userAgent || "");
  if (IS_BOT) return;

  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";

  const detectPageKey = () => {
    const attr = document.body?.dataset?.page;
    if (attr) return attr;
    const p = (location.pathname || "").toLowerCase();
    if (p.includes("projet1")) return "projet1";
    if (p.includes("projet2")) return "projet2";
    if (p.includes("projet3")) return "projet3";
    return "index";
  };

  const PAGE_KEY = detectPageKey();
  const PAGE_NAMES = {
    index: "Accueil (index)",
    projet1: "Galerie (page 1)",
    projet2: "Publications (page 2)",
    projet3: "Atelier créateur (page 3)"
  };

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  let currentConfig = {
    page_key: PAGE_KEY,
    is_public: PAGE_KEY !== "projet3",
    locked: PAGE_KEY === "projet3" && !isAdmin(getCurrentUser()),
    title: "",
    subtitle: "",
    blocks: []
  };

  /* ===== Bouton ⚙️ Paramètres de la page (visible uniquement pour Unjoueur001) ===== */
  const gearBtn = document.createElement("button");
  gearBtn.type = "button";
  gearBtn.id = "page-settings-btn";
  gearBtn.className = "notif-bell-btn page-gear-btn";
  gearBtn.setAttribute("aria-label", "Paramètres de cette page");
  gearBtn.setAttribute("aria-haspopup", "dialog");
  gearBtn.title = "Paramètres de cette page (Unjoueur001)";
  gearBtn.textContent = "⚙️";
  gearBtn.hidden = true;

  const mountGearButton = () => {
    const target = document.querySelector(".nav-tools") || document.querySelector(".nav-inner");
    if (target && gearBtn.parentElement !== target) target.appendChild(gearBtn);
  };
  mountGearButton();
  setTimeout(mountGearButton, 150);

  /* ===== Bandeau discret "Page privée" pour Unjoueur001 ===== */
  const privateBanner = document.createElement("div");
  privateBanner.id = "page-private-banner";
  privateBanner.className = "page-private-banner";
  privateBanner.hidden = true;
  privateBanner.innerHTML = `<span>🔒 Cette page est en mode <strong>privé</strong> (seul Unjoueur001 peut la voir).</span> <button type="button" class="page-banner-btn">Paramètres ⚙️</button>`;
  document.body.prepend(privateBanner);

  /* ===== Écran verrouillé pour les visiteurs si la page est privée ===== */
  const privateGate = document.createElement("div");
  privateGate.id = "page-private-gate";
  privateGate.className = "page-private-gate";
  privateGate.hidden = true;
  privateGate.innerHTML = `
    <div class="page-gate-card">
      <div class="page-gate-icon" aria-hidden="true">🔒</div>
      <h2>Page privée</h2>
      <p>Cette page est actuellement privée ou en construction par <strong>Unjoueur001</strong>.</p>
      <a href="index.html" class="btn btn-primary">← Retour à l'accueil</a>
    </div>
  `;
  document.body.appendChild(privateGate);

  /* ===== Modale Paramètres de la page ===== */
  const dlg = document.createElement("dialog");
  dlg.id = "page-settings-dialog";
  dlg.className = "notif-dialog";
  dlg.setAttribute("aria-labelledby", "ps-titre");
  dlg.innerHTML = `
    <div class="notif-head">
      <h2 id="ps-titre">⚙️ Paramètres — ${PAGE_NAMES[PAGE_KEY] || PAGE_KEY}</h2>
      <button type="button" id="ps-close" class="cookie-close" aria-label="Fermer">✕</button>
    </div>

    <form id="ps-form" class="studio-form">
      <div class="ps-visibility-box">
        <span class="ps-label">Accès à cette page</span>
        <div class="courrier-tabs" role="radiogroup" aria-label="Visibilité de la page">
          <button type="button" class="courrier-tab" data-vis="public">🌐 Publique (tout le monde)</button>
          <button type="button" class="courrier-tab" data-vis="private">🔒 Privée (seul Unjoueur001)</button>
        </div>
      </div>

      <div class="auth-field">
        <label for="ps-page-title">Titre personnalisé de la page (optionnel)</label>
        <input id="ps-page-title" type="text" maxlength="160" placeholder="Laisser vide pour garder le titre par défaut">
      </div>

      <div class="auth-field">
        <label for="ps-page-subtitle">Sous-titre personnalisé (optionnel)</label>
        <input id="ps-page-subtitle" type="text" maxlength="400" placeholder="Laisser vide pour garder le sous-titre par défaut">
      </div>

      <div class="studio-footer">
        <p id="ps-status" class="studio-status" role="status" aria-live="polite"></p>
        <button type="submit" id="ps-save" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  `;
  document.body.appendChild(dlg);

  const visBtns = dlg.querySelectorAll("[data-vis]");
  const inTitle = dlg.querySelector("#ps-page-title");
  const inSub = dlg.querySelector("#ps-page-subtitle");
  const statusEl = dlg.querySelector("#ps-status");
  const saveBtn = dlg.querySelector("#ps-save");
  let selectedPublic = currentConfig.is_public;

  const syncVisButtons = () => {
    visBtns.forEach((b) => {
      const isPub = b.dataset.vis === "public";
      b.classList.toggle("active", isPub === selectedPublic);
    });
  };
  visBtns.forEach((b) => {
    b.addEventListener("click", () => {
      selectedPublic = b.dataset.vis === "public";
      syncVisButtons();
    });
  });

  const applyConfigToDom = () => {
    const admin = isAdmin(getCurrentUser());
    gearBtn.hidden = !admin;

    const locked = !currentConfig.is_public && !admin;
    privateGate.hidden = !locked;
    document.body.classList.toggle("page-is-locked", locked);
    privateBanner.hidden = !(admin && !currentConfig.is_public);

    if (currentConfig.title) {
      const h1 = document.querySelector("main h1, .hero h1, .page-header h1");
      if (h1) h1.textContent = currentConfig.title;
    }
    if (currentConfig.subtitle) {
      const sub = document.querySelector(".hero-subtitle, .page-header p");
      if (sub) sub.textContent = currentConfig.subtitle;
    }

    window.PORTFOLIO_PAGE_CONFIG = currentConfig;
    document.dispatchEvent(new CustomEvent("page:config", { detail: currentConfig }));
  };

  const loadPageConfig = async () => {
    const headers = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const res = await fetch(`${API_BASE}/api/pages/${PAGE_KEY}`, { cache: "no-store", headers });
      if (res.ok) {
        const data = await res.json();
        currentConfig = {
          page_key: PAGE_KEY,
          is_public: Boolean(data.is_public),
          locked: Boolean(data.locked),
          title: data.title || "",
          subtitle: data.subtitle || "",
          blocks: Array.isArray(data.blocks) ? data.blocks : []
        };
      }
    } catch {}
    applyConfigToDom();
  };

  const openSettings = () => {
    if (!isAdmin(getCurrentUser())) return;
    selectedPublic = currentConfig.is_public;
    syncVisButtons();
    if (inTitle) inTitle.value = currentConfig.title || "";
    if (inSub) inSub.value = currentConfig.subtitle || "";
    if (statusEl) statusEl.textContent = "";
    if (!dlg.open) dlg.showModal();
  };

  gearBtn.addEventListener("click", openSettings);
  privateBanner.querySelector(".page-banner-btn")?.addEventListener("click", openSettings);
  dlg.querySelector("#ps-close")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  dlg.querySelector("#ps-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (saveBtn) saveBtn.disabled = true;
    if (statusEl) { statusEl.textContent = "Enregistrement…"; statusEl.dataset.error = "false"; }
    try {
      const res = await fetch(`${API_BASE}/api/pages/${PAGE_KEY}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          is_public: selectedPublic,
          title: inTitle?.value.trim() || "",
          subtitle: inSub?.value.trim() || ""
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);
      currentConfig = {
        ...currentConfig,
        is_public: Boolean(data.is_public),
        locked: false,
        title: data.title || "",
        subtitle: data.subtitle || ""
      };
      applyConfigToDom();
      if (statusEl) {
        statusEl.textContent = selectedPublic ? "Page passée en Publique ✓" : "Page passée en Privée 🔒";
        statusEl.dataset.error = "false";
      }
    } catch (err) {
      if (statusEl) { statusEl.textContent = err.message; statusEl.dataset.error = "true"; }
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  document.addEventListener("auth:change", () => {
    mountGearButton();
    applyConfigToDom();
    loadPageConfig();
  });

  applyConfigToDom();
  loadPageConfig();
})();
