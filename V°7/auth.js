(() => {
  "use strict";
  const IS_BOT = /bot|crawler|spider|googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|lighthouse|pagespeed|headlesschrome|facebookexternalhit|twitterbot|discordbot/i.test(navigator.userAgent || "");
  if (IS_BOT) return; /* Laisse les robots SEO (Googlebot, Lighthouse, réseaux sociaux) lire tout le contenu sans mur de connexion */

  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const VISIT_MARK = "portfolio-user-visit-counted";
  const AFK_DELAY_MS = 120_000; /* 2 min d'inactivité -> passe automatiquement en AFK (orange) */

  const STATUS_LABELS = {
    online: "En ligne",
    afk: "AFK (absent)",
    dnd: "Ne pas déranger",
    offline: "Hors ligne"
  };

  /* Génère une icône pixel-art du chat orange en data URL pour l'avatar par défaut "Le chat" */
  const buildChatAvatarDataUrl = () => {
    const cv = document.createElement("canvas");
    cv.width = 16; cv.height = 16;
    const g = cv.getContext("2d");
    const C = { D: "#b8530f", M: "#ec7d1c", O: "#f7a440", W: "#ffe2b8", P: "#e8837c", E: "#3b1d0a" };
    const art = [
      "................",
      "..DD......DD....",
      "..DMD....DMD....",
      "..DMMDDDDMMD....",
      ".DOOOMOOMOOOD...",
      ".DOOOOOOOOOOD...",
      ".DOEOWWWOWOED...",
      ".DOOWWPPWWOOD...",
      ".DOOWWWWWWOOD...",
      "..DOOOOOOOOD....",
      "..DOOWWWWOOD....",
      "..DMOOOOOOMD....",
      ".DMOOOOOOOOMD...",
      ".DMWWOMMOWWMD...",
      "..DDDDDDDDDD....",
      "................"
    ];
    g.fillStyle = "#e6f4ec";
    g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const col = C[art[y][x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
    return cv.toDataURL();
  };
  const CHAT_AVATAR_URL = buildChatAvatarDataUrl();

  const getPierreAvatarSrc = () => {
    const s = document.documentElement.dataset.saison || "hiver";
    const map = { hiver: "pierre-hiver.gif", printemps: "pierre-printemps.gif", ete: "pierre-ete.gif", automne: "pierre-automne.gif" };
    return map[s] || "pierre-hiver.gif";
  };

  let currentUser = null;
  let challengeId = "";
  let mode = "login";
  let registerAvatarValue = "preset:letter";
  let profileAvatarValue = null;
  let effectiveStatus = "offline";
  let preferredStatus = "online";
  let afkTimer = null;

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch {} };
  const getCachedUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; } };
  const setCachedUser = (u) => { try { if (u) localStorage.setItem(USER_KEY, JSON.stringify(u)); else localStorage.removeItem(USER_KEY); } catch {} };

  /* Ne bloque la page sur fond blanc que si aucun compte n'est déjà connecté dans localStorage */
  if (!getToken() || !getCachedUser()) {
    document.documentElement.classList.add("auth-locked");
  }

  const resizeImageToDataUrl = (file, maxSize = 200) => new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Choisis une image valide (PNG, JPG, WebP, GIF)."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL("image/webp", 0.85));
      };
      img.onerror = () => reject(new Error("Impossible de lire cette image."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Erreur de lecture du fichier."));
    reader.readAsDataURL(file);
  });

  const apiFetch = async (path, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.detail || `Erreur ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  };

  const evaluatePassword = (pw) => {
    const checks = {
      len: pw.length >= 8,
      upper: /[A-Z]/.test(pw),
      lower: /[a-z]/.test(pw),
      digit: /\d/.test(pw),
      special: /[^A-Za-z0-9]/.test(pw)
    };
    const score = [checks.len, checks.upper, checks.lower, checks.digit, checks.special].filter(Boolean).length;
    const valid = checks.len && checks.upper && checks.lower && checks.digit;
    const label = !pw ? "" : score <= 2 ? "Faible" : score === 3 ? "Moyen" : score === 4 ? "Bon" : "Très fort";
    return { score, valid, label };
  };

  /* ===== Construction de l'écran de connexion (fond blanc + anti-robot) ===== */
  const overlay = document.createElement("div");
  overlay.id = "auth-overlay";
  overlay.className = "auth-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "auth-title");
  overlay.innerHTML = `
    <div class="auth-card">
      <div class="auth-brand">Portfolio<span>.</span></div>
      <h1 id="auth-title">Connexion au site</h1>
      <p class="auth-sub">Connecte-toi ou crée un compte pour accéder au portfolio.</p>

      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab active" data-mode="login" role="tab" aria-selected="true">Se connecter</button>
        <button type="button" class="auth-tab" data-mode="register" role="tab" aria-selected="false">Créer un compte</button>
      </div>

      <form id="auth-form" class="auth-form" novalidate>
        <div class="auth-field">
          <label for="auth-username">Pseudo</label>
          <input id="auth-username" name="username" type="text" autocomplete="username" minlength="3" maxlength="24" required placeholder="ex: Unjoueur001">
          <span id="auth-username-hint" class="auth-hint" aria-live="polite"></span>
        </div>

        <div class="auth-field">
          <label for="auth-password">Mot de passe</label>
          <input id="auth-password" name="password" type="password" autocomplete="current-password" minlength="8" required placeholder="8 car. min, 1 maj., 1 min., 1 chiffre">
          <div id="auth-pw-meter" class="pw-meter auth-register-only" hidden>
            <div class="pw-bar"><span id="auth-pw-fill"></span></div>
            <span id="auth-pw-label" class="auth-hint">8 car. min · 1 majuscule · 1 minuscule · 1 chiffre</span>
          </div>
        </div>

        <div class="auth-field auth-register-only" hidden>
          <label>Image de profil par défaut (ou importe la tienne)</label>
          <div class="avatar-presets" id="auth-presets" role="radiogroup" aria-label="Choisir un avatar par défaut">
            <button type="button" class="avatar-preset active" data-preset="preset:letter">
              <span class="preset-thumb" data-thumb="letter">A</span>
              <span>Lettre</span>
            </button>
            <button type="button" class="avatar-preset" data-preset="preset:pierre">
              <span class="preset-thumb"><img src="${getPierreAvatarSrc()}" alt="Pierre" class="pixel-img"></span>
              <span>Pierre</span>
            </button>
            <button type="button" class="avatar-preset" data-preset="preset:chat">
              <span class="preset-thumb"><img src="${CHAT_AVATAR_URL}" alt="Le chat" class="pixel-img"></span>
              <span>Le chat</span>
            </button>
          </div>
          <div class="auth-avatar-row">
            <div id="auth-avatar-preview" class="auth-avatar-circle" aria-hidden="true">A</div>
            <input id="auth-avatar" type="file" accept="image/*">
          </div>
        </div>

        <div class="auth-bot-box">
          <label class="auth-check-label">
            <input id="auth-human" type="checkbox" required>
            <span>Je ne suis pas un robot</span>
          </label>
          <div class="auth-challenge-row">
            <span id="auth-question" class="auth-question">Chargement...</span>
            <input id="auth-answer" type="number" inputmode="numeric" required placeholder="?" aria-label="Réponse au calcul anti-robot">
            <button type="button" id="auth-refresh-bot" class="auth-mini-btn" title="Nouveau calcul" aria-label="Recharger le calcul anti-robot">↻</button>
          </div>
        </div>

        <p id="auth-error" class="auth-error" role="alert"></p>
        <button type="submit" id="auth-submit" class="auth-submit">Se connecter</button>
      </form>
    </div>
  `;

  /* ===== Construction de la modale Profil ===== */
  const profileDlg = document.createElement("dialog");
  profileDlg.id = "profil-dialog";
  profileDlg.className = "profil-dialog";
  profileDlg.setAttribute("aria-labelledby", "profil-title");
  profileDlg.innerHTML = `
    <div class="profil-head">
      <h2 id="profil-title">Mon profil</h2>
      <button type="button" id="profil-close" class="profil-close" aria-label="Fermer la fenêtre de profil">✕</button>
    </div>

    <div class="profil-summary">
      <div class="avatar-status-wrap avatar-status-big">
        <div id="profil-avatar-big" class="profil-avatar-big"></div>
        <span id="profil-dot-big" class="status-dot status-online" title="En ligne"></span>
      </div>
      <div>
        <strong id="profil-name-big" class="profil-name-big"></strong>
        <p class="profil-status-line" id="profil-status-text">En ligne</p>
        <p class="profil-visits">Visites sur ce site : <strong id="profil-visit-count">0</strong></p>
      </div>
    </div>

    <div class="profil-ids" aria-label="Identifiants du compte et de la session">
      <div class="profil-id-row">
        <span class="profil-id-label">ID public du compte (permanent, non modifiable)</span>
        <div class="profil-id-box">
          <code id="profil-account-id" class="profil-id-val">—</code>
          <button type="button" class="profil-copy-btn" data-copy="profil-account-id" title="Copier l'ID de compte">Copier</button>
        </div>
      </div>
      <div class="profil-id-row">
        <span class="profil-id-label">ID de session (change à chaque connexion)</span>
        <div class="profil-id-box">
          <code id="profil-session-id" class="profil-id-val">—</code>
          <button type="button" class="profil-copy-btn" data-copy="profil-session-id" title="Copier l'ID de session">Copier</button>
        </div>
      </div>
    </div>

    <form id="profil-form" class="auth-form">
      <div class="auth-field">
        <label>Mon statut</label>
        <div class="status-picker" id="profil-status-picker" role="radiogroup" aria-label="Choisir mon statut">
          <button type="button" class="status-choice" data-status="online"><span class="status-dot status-online"></span>En ligne</button>
          <button type="button" class="status-choice" data-status="afk"><span class="status-dot status-afk"></span>AFK</button>
          <button type="button" class="status-choice" data-status="dnd"><span class="status-dot status-dnd"></span>Ne pas déranger</button>
          <button type="button" class="status-choice" data-status="offline"><span class="status-dot status-offline"></span>Hors ligne</button>
        </div>
      </div>

      <div class="auth-field">
        <label for="profil-username">Changer de pseudo</label>
        <input id="profil-username" type="text" minlength="3" maxlength="24" required>
      </div>

      <div class="auth-field">
        <label>Image de profil (par défaut ou personnalisée)</label>
        <div class="avatar-presets" id="profil-presets" role="radiogroup" aria-label="Choisir un avatar par défaut">
          <button type="button" class="avatar-preset" data-preset="preset:letter">
            <span class="preset-thumb" data-thumb="letter">A</span>
            <span>Lettre</span>
          </button>
          <button type="button" class="avatar-preset" data-preset="preset:pierre">
            <span class="preset-thumb"><img src="${getPierreAvatarSrc()}" alt="Pierre" class="pixel-img"></span>
            <span>Pierre</span>
          </button>
          <button type="button" class="avatar-preset" data-preset="preset:chat">
            <span class="preset-thumb"><img src="${CHAT_AVATAR_URL}" alt="Le chat" class="pixel-img"></span>
            <span>Le chat</span>
          </button>
        </div>
        <input id="profil-avatar-input" type="file" accept="image/*">
      </div>

      <div class="auth-field">
        <label for="profil-cur-pw">Mot de passe actuel (pour changer de mot de passe)</label>
        <input id="profil-cur-pw" type="password" autocomplete="current-password" placeholder="Laisser vide pour ne pas changer">
      </div>

      <div class="auth-field">
        <label for="profil-new-pw">Nouveau mot de passe (8 car. min, 1 maj., 1 min., 1 chiffre)</label>
        <input id="profil-new-pw" type="password" autocomplete="new-password" minlength="8" placeholder="Ex: MonSite2026!">
      </div>

      <p id="profil-msg" class="auth-hint" role="status" aria-live="polite"></p>

      <div class="profil-actions">
        <button type="submit" class="auth-submit">Enregistrer</button>
        <button type="button" id="profil-logout" class="profil-logout">Se déconnecter</button>
      </div>
    </form>
  `;

  const buildLetterAvatarDataUrl = (username) => {
    const letter = ((username || "?").trim().slice(0, 1) || "?").toUpperCase();
    const cv = document.createElement("canvas");
    cv.width = 64; cv.height = 64;
    const g = cv.getContext("2d");
    g.fillStyle = "#cde8d6";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#13422a";
    g.font = "800 34px system-ui, -apple-system, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(letter, 32, 34);
    return cv.toDataURL();
  };

  const renderAvatarInto = (el, avatarValue, username) => {
    if (!el) return;
    el.replaceChildren();
    const val = avatarValue || "preset:letter";
    const img = document.createElement("img");
    if (val === "preset:pierre") {
      img.src = getPierreAvatarSrc();
      img.alt = "Pierre";
      img.className = "pixel-img";
    } else if (val === "preset:chat") {
      img.src = CHAT_AVATAR_URL;
      img.alt = "Le chat";
      img.className = "pixel-img";
    } else if (val.startsWith("data:image/")) {
      img.src = val;
      img.alt = "";
      img.onerror = () => { img.onerror = null; img.src = buildLetterAvatarDataUrl(username); };
    } else {
      img.src = buildLetterAvatarDataUrl(username);
      img.alt = "";
    }
    el.append(img);
  };

  const applyStatusDots = (status) => {
    effectiveStatus = status || "offline";
    const label = STATUS_LABELS[effectiveStatus] || "Hors ligne";
    const cls = `status-dot status-${effectiveStatus}`;
    const navDot = navProfilBtn?.querySelector(".status-dot");
    if (navDot) { navDot.className = cls; navDot.title = label; }
    const bigDot = profileDlg.querySelector("#profil-dot-big");
    if (bigDot) { bigDot.className = cls; bigDot.title = label; }
    const txt = profileDlg.querySelector("#profil-status-text");
    if (txt) txt.textContent = label;
    profileDlg.querySelectorAll(".status-choice").forEach((b) => {
      b.classList.toggle("active", b.dataset.status === effectiveStatus);
    });
  };

  /* Détection AFK automatique après 2 min sans activité si l'utilisateur est en ligne */
  const resetAfkTimer = () => {
    if (!currentUser) return;
    clearTimeout(afkTimer);
    if (preferredStatus === "online" && effectiveStatus === "afk") {
      applyStatusDots("online");
      apiFetch("/api/auth/status", { method: "PATCH", body: JSON.stringify({ status: "online" }) }).catch(() => {});
    }
    if (preferredStatus === "online") {
      afkTimer = setTimeout(() => {
        if (!currentUser || preferredStatus !== "online") return;
        applyStatusDots("afk");
        apiFetch("/api/auth/status", { method: "PATCH", body: JSON.stringify({ status: "afk" }) }).catch(() => {});
      }, AFK_DELAY_MS);
    }
  };
  ["pointerdown", "keydown", "scroll", "mousemove"].forEach((ev) => {
    addEventListener(ev, resetAfkTimer, { passive: true });
  });

  /* ===== Bouton "Profil" dans la barre de navigation sur toutes les pages ===== */
  let navProfilBtn = null;
  const ensureNavProfileButton = () => {
    const navLinks = document.querySelector(".nav-links");
    if (!navLinks) return;
    if (!navProfilBtn) {
      const li = document.createElement("li");
      li.className = "nav-profil-item";
      navProfilBtn = document.createElement("button");
      navProfilBtn.type = "button";
      navProfilBtn.id = "nav-profil-btn";
      navProfilBtn.className = "nav-profil-btn";
      navProfilBtn.setAttribute("aria-haspopup", "dialog");
      navProfilBtn.innerHTML = `<span class="avatar-status-wrap"><span class="nav-profil-avatar" aria-hidden="true"></span><span class="status-dot status-offline" aria-hidden="true"></span></span><span>Profil</span>`;
      navProfilBtn.addEventListener("click", openProfileModal);
      li.append(navProfilBtn);
      navLinks.append(li);
    }
    if (currentUser) {
      renderAvatarInto(navProfilBtn.querySelector(".nav-profil-avatar"), currentUser.avatar, currentUser.username);
      applyStatusDots(effectiveStatus);
      navProfilBtn.setAttribute("aria-label", `Ouvrir le profil de ${currentUser.username} (${STATUS_LABELS[effectiveStatus]})`);
    } else {
      applyStatusDots("offline");
    }
  };

  const highlightPreset = (container, value) => {
    container?.querySelectorAll(".avatar-preset").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === value);
    });
  };

  const openProfileModal = async () => {
    if (!currentUser) return;
    try {
      const data = await apiFetch("/api/auth/me");
      currentUser = data.user;
    } catch {}
    const letter = (currentUser.username || "?").slice(0, 1).toUpperCase();
    const letterThumb = profileDlg.querySelector('[data-thumb="letter"]');
    if (letterThumb) letterThumb.textContent = letter;
    renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), currentUser.avatar, currentUser.username);
    profileDlg.querySelector("#profil-name-big").textContent = currentUser.username;
    profileDlg.querySelector("#profil-visit-count").textContent = String(currentUser.visit_count);
    const accEl = profileDlg.querySelector("#profil-account-id");
    const sesEl = profileDlg.querySelector("#profil-session-id");
    if (accEl) accEl.textContent = currentUser.account_id || "—";
    if (sesEl) sesEl.textContent = currentUser.session_id || "—";
    profileDlg.querySelector("#profil-username").value = currentUser.username;
    profileDlg.querySelector("#profil-cur-pw").value = "";
    profileDlg.querySelector("#profil-new-pw").value = "";
    profileDlg.querySelector("#profil-avatar-input").value = "";
    profileDlg.querySelector("#profil-msg").textContent = "";
    profileAvatarValue = null;
    highlightPreset(profileDlg.querySelector("#profil-presets"), currentUser.avatar);
    applyStatusDots(effectiveStatus);
    profileDlg.showModal();
  };

  const emitAuthChange = (user) => {
    window.PORTFOLIO_USER = user || null;
    document.dispatchEvent(new CustomEvent("auth:change", { detail: { user: user || null } }));
  };

  const unlockSite = (user) => {
    currentUser = user;
    setCachedUser(user);
    preferredStatus = user.status || "online";
    effectiveStatus = preferredStatus;
    document.documentElement.classList.remove("auth-locked");
    overlay.hidden = true;
    ensureNavProfileButton();
    applyStatusDots(effectiveStatus);
    resetAfkTimer();
    emitAuthChange(user);
  };

  const lockSite = () => {
    currentUser = null;
    setCachedUser(null);
    clearTimeout(afkTimer);
    preferredStatus = "offline";
    applyStatusDots("offline");
    document.documentElement.classList.add("auth-locked");
    overlay.hidden = false;
    loadChallenge();
    emitAuthChange(null);
  };

  const loadChallenge = async () => {
    const qEl = overlay.querySelector("#auth-question");
    const ansEl = overlay.querySelector("#auth-answer");
    if (ansEl) ansEl.value = "";
    try {
      const data = await apiFetch("/api/auth/challenge");
      challengeId = data.challenge_id;
      if (qEl) qEl.textContent = data.question;
    } catch {
      if (qEl) qEl.textContent = "Serveur en réveil… clique sur ↻";
    }
  };

  const initUI = () => {
    document.body.append(overlay, profileDlg);

    const tabs = overlay.querySelectorAll(".auth-tab");
    const regOnly = overlay.querySelectorAll(".auth-register-only");
    const titleEl = overlay.querySelector("#auth-title");
    const submitBtn = overlay.querySelector("#auth-submit");
    const errEl = overlay.querySelector("#auth-error");
    const userInput = overlay.querySelector("#auth-username");
    const hintEl = overlay.querySelector("#auth-username-hint");
    const pwInput = overlay.querySelector("#auth-password");
    const pwFill = overlay.querySelector("#auth-pw-fill");
    const pwLabel = overlay.querySelector("#auth-pw-label");
    const avatarInput = overlay.querySelector("#auth-avatar");
    const avatarPreview = overlay.querySelector("#auth-avatar-preview");
    const authPresets = overlay.querySelector("#auth-presets");

    const switchMode = (newMode) => {
      mode = newMode;
      tabs.forEach((t) => {
        const active = t.dataset.mode === mode;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      regOnly.forEach((el) => { el.hidden = mode !== "register"; });
      titleEl.textContent = mode === "register" ? "Créer un compte" : "Connexion au site";
      submitBtn.textContent = mode === "register" ? "Créer mon compte" : "Se connecter";
      pwInput.autocomplete = mode === "register" ? "new-password" : "current-password";
      errEl.textContent = "";
      hintEl.textContent = "";
    };
    tabs.forEach((t) => t.addEventListener("click", () => switchMode(t.dataset.mode)));

    /* Indicateur de robustesse du mot de passe en direct */
    pwInput.addEventListener("input", () => {
      if (mode !== "register") return;
      const res = evaluatePassword(pwInput.value);
      const pct = Math.min(100, res.score * 20);
      pwFill.style.width = `${pct}%`;
      pwFill.dataset.level = res.score <= 2 ? "weak" : res.score === 3 ? "mid" : "strong";
      pwLabel.textContent = pwInput.value
        ? `Sécurité : ${res.label}${res.valid ? " ✓" : " (8 car., 1 maj., 1 min., 1 chiffre)"}`
        : "8 car. min · 1 majuscule · 1 minuscule · 1 chiffre";
      pwLabel.dataset.state = res.valid ? "ok" : "err";
    });

    /* Disponibilité du pseudo + mise à jour de l'initiale sur l'avatar Lettre */
    let checkTimer = null;
    userInput.addEventListener("input", () => {
      const val = userInput.value.trim();
      const first = (val.slice(0, 1) || "A").toUpperCase();
      const thumb = authPresets.querySelector('[data-thumb="letter"]');
      if (thumb) thumb.textContent = first;
      if (registerAvatarValue === "preset:letter") renderAvatarInto(avatarPreview, "preset:letter", val || "A");

      clearTimeout(checkTimer);
      if (mode !== "register") { hintEl.textContent = ""; return; }
      if (val.length < 3) { hintEl.textContent = "3 caractères minimum."; hintEl.dataset.state = "err"; return; }
      checkTimer = setTimeout(async () => {
        try {
          const r = await apiFetch(`/api/auth/check-username?username=${encodeURIComponent(val)}`);
          if (!r.valid) { hintEl.textContent = "Caractères autorisés : lettres, chiffres, _ . -"; hintEl.dataset.state = "err"; }
          else if (r.available) { hintEl.textContent = "Pseudo disponible !"; hintEl.dataset.state = "ok"; }
          else { hintEl.textContent = "Ce pseudo est déjà pris."; hintEl.dataset.state = "err"; }
        } catch {}
      }, 280);
    });

    /* Sélection d'un avatar par défaut à l'inscription */
    authPresets.querySelectorAll(".avatar-preset").forEach((b) => {
      b.addEventListener("click", () => {
        registerAvatarValue = b.dataset.preset;
        avatarInput.value = "";
        highlightPreset(authPresets, registerAvatarValue);
        renderAvatarInto(avatarPreview, registerAvatarValue, userInput.value.trim() || "A");
      });
    });

    avatarInput.addEventListener("change", async () => {
      const f = avatarInput.files?.[0];
      if (!f) return;
      try {
        registerAvatarValue = await resizeImageToDataUrl(f);
        highlightPreset(authPresets, "");
        renderAvatarInto(avatarPreview, registerAvatarValue, userInput.value.trim());
      } catch (e) {
        errEl.textContent = e.message;
      }
    });

    overlay.querySelector("#auth-refresh-bot").addEventListener("click", loadChallenge);

    overlay.querySelector("#auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      if (!overlay.querySelector("#auth-human").checked) {
        errEl.textContent = "Coche la case « Je ne suis pas un robot ».";
        return;
      }
      const username = userInput.value.trim();
      const password = pwInput.value;
      if (mode === "register" && !evaluatePassword(password).valid) {
        errEl.textContent = "Le mot de passe doit faire 8 caractères min. avec 1 majuscule, 1 minuscule et 1 chiffre.";
        return;
      }
      const challenge_answer = overlay.querySelector("#auth-answer").value.trim();
      submitBtn.disabled = true;

      try {
        const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
        const payload = { username, password, challenge_id: challengeId, challenge_answer };
        if (mode === "register") payload.avatar = registerAvatarValue;
        const data = await apiFetch(endpoint, { method: "POST", body: JSON.stringify(payload) });
        setToken(data.token);
        try { sessionStorage.setItem(VISIT_MARK, "1"); } catch {}
        unlockSite(data.user);
      } catch (err) {
        errEl.textContent = err.message;
        loadChallenge();
      } finally {
        submitBtn.disabled = false;
      }
    });

    /* ===== Gestion de la modale Profil ===== */
    profileDlg.querySelector("#profil-close").addEventListener("click", () => profileDlg.close());
    profileDlg.addEventListener("click", (e) => { if (e.target === profileDlg) profileDlg.close(); });
    profileDlg.querySelectorAll(".profil-copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = profileDlg.querySelector(`#${btn.dataset.copy}`);
        const text = target?.textContent?.trim() || "";
        if (!text || text === "—") return;
        try {
          await navigator.clipboard.writeText(text);
          const prev = btn.textContent;
          btn.textContent = "Copié !";
          setTimeout(() => { btn.textContent = prev; }, 1400);
        } catch {}
      });
    });

    /* Changement de statut en un clic */
    profileDlg.querySelectorAll(".status-choice").forEach((b) => {
      b.addEventListener("click", async () => {
        const s = b.dataset.status;
        preferredStatus = s;
        applyStatusDots(s);
        resetAfkTimer();
        try {
          const data = await apiFetch("/api/auth/status", { method: "PATCH", body: JSON.stringify({ status: s }) });
          currentUser = data.user;
          ensureNavProfileButton();
        } catch {}
      });
    });

    /* Choix d'avatar par défaut dans Profil */
    const profilPresets = profileDlg.querySelector("#profil-presets");
    profilPresets.querySelectorAll(".avatar-preset").forEach((b) => {
      b.addEventListener("click", () => {
        profileAvatarValue = b.dataset.preset;
        profileDlg.querySelector("#profil-avatar-input").value = "";
        highlightPreset(profilPresets, profileAvatarValue);
        renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), profileAvatarValue, currentUser?.username);
        const msg = profileDlg.querySelector("#profil-msg");
        msg.textContent = "Avatar sélectionné. Clique sur Enregistrer.";
        msg.dataset.state = "ok";
      });
    });

    profileDlg.querySelector("#profil-avatar-input").addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      const msg = profileDlg.querySelector("#profil-msg");
      if (!f) { profileAvatarValue = null; return; }
      try {
        profileAvatarValue = await resizeImageToDataUrl(f);
        highlightPreset(profilPresets, "");
        renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), profileAvatarValue, currentUser?.username);
        msg.textContent = "Image prête. Clique sur Enregistrer.";
        msg.dataset.state = "ok";
      } catch (err) {
        msg.textContent = err.message;
        msg.dataset.state = "err";
      }
    });

    profileDlg.querySelector("#profil-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = profileDlg.querySelector("#profil-msg");
      msg.textContent = "";
      const body = {
        username: profileDlg.querySelector("#profil-username").value.trim(),
        status: preferredStatus
      };
      if (profileAvatarValue !== null) body.avatar = profileAvatarValue;
      const curPw = profileDlg.querySelector("#profil-cur-pw").value;
      const newPw = profileDlg.querySelector("#profil-new-pw").value;
      if (newPw) {
        if (!evaluatePassword(newPw).valid) {
          msg.textContent = "Nouveau mot de passe trop faible (8 car., 1 maj., 1 min., 1 chiffre).";
          msg.dataset.state = "err";
          return;
        }
        body.current_password = curPw;
        body.new_password = newPw;
      }

      try {
        const data = await apiFetch("/api/auth/profile", { method: "PATCH", body: JSON.stringify(body) });
        if (data.token) setToken(data.token);
        currentUser = data.user;
        const accEl = profileDlg.querySelector("#profil-account-id");
        const sesEl = profileDlg.querySelector("#profil-session-id");
        if (accEl) accEl.textContent = currentUser.account_id || "—";
        if (sesEl) sesEl.textContent = currentUser.session_id || "—";
        setCachedUser(currentUser);
        emitAuthChange(currentUser);
        profileAvatarValue = null;
        renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), currentUser.avatar, currentUser.username);
        profileDlg.querySelector("#profil-name-big").textContent = currentUser.username;
        profileDlg.querySelector("#profil-cur-pw").value = "";
        profileDlg.querySelector("#profil-new-pw").value = "";
        ensureNavProfileButton();
        msg.textContent = "Profil mis à jour !";
        msg.dataset.state = "ok";
      } catch (err) {
        msg.textContent = err.message;
        msg.dataset.state = "err";
      }
    });

    profileDlg.querySelector("#profil-logout").addEventListener("click", async () => {
      try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
      setToken("");
      try { sessionStorage.removeItem(VISIT_MARK); } catch {}
      profileDlg.close();
      lockSite();
    });

    /* Vérification de session au chargement (instantanée via localStorage, puis synchro serveur) */
    const token = getToken();
    const cached = getCachedUser();
    if (!token) {
      lockSite();
      return;
    }

    if (cached) {
      unlockSite(cached);
    }

    const alreadyCounted = (() => { try { return Boolean(sessionStorage.getItem(VISIT_MARK)); } catch { return false; } })();
    const checkEndpoint = alreadyCounted ? "/api/auth/me" : "/api/auth/visit";
    const checkMethod = alreadyCounted ? "GET" : "POST";

    apiFetch(checkEndpoint, { method: checkMethod })
      .then((data) => {
        try { sessionStorage.setItem(VISIT_MARK, "1"); } catch {}
        unlockSite(data.user);
      })
      .catch((err) => {
        /* Ne déconnecte que si la session est vraiment refusée (401), pas si le serveur se réveille */
        if (err && err.status === 401) {
          setToken("");
          lockSite();
        } else if (!cached) {
          lockSite();
        }
      });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUI);
  else initUI();
})();
