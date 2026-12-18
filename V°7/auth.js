(() => {
  "use strict";
  const EST_LOCAL = location.hostname === "127.0.0.1" || location.hostname === "localhost" || location.protocol === "file:";
  const API_BASE = window.VISITS_API_URL || (EST_LOCAL ? "http://127.0.0.1:8000" : "https://portfolio-visits-api.onrender.com");
  const TOKEN_KEY = "portfolio-auth-token";
  const VISIT_MARK = "portfolio-user-visit-counted";

  let currentUser = null;
  let challengeId = "";
  let mode = "login"; /* "login" | "register" */
  let registerAvatarData = "";
  let profileAvatarData = null;

  /* Masque immédiatement le site sur fond blanc tant que la connexion n'est pas validée */
  document.documentElement.classList.add("auth-locked");

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch {} };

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
    if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);
    return data;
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
          <input id="auth-password" name="password" type="password" autocomplete="current-password" minlength="6" required placeholder="6 caractères minimum">
        </div>

        <div class="auth-field auth-register-only" hidden>
          <label for="auth-avatar">Image de profil (optionnel)</label>
          <div class="auth-avatar-row">
            <div id="auth-avatar-preview" class="auth-avatar-circle" aria-hidden="true">?</div>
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
      <div id="profil-avatar-big" class="profil-avatar-big"></div>
      <div>
        <strong id="profil-name-big" class="profil-name-big"></strong>
        <p class="profil-visits">Visites sur ce site : <strong id="profil-visit-count">0</strong></p>
      </div>
    </div>

    <form id="profil-form" class="auth-form">
      <div class="auth-field">
        <label for="profil-username">Changer de pseudo</label>
        <input id="profil-username" type="text" minlength="3" maxlength="24" required>
      </div>

      <div class="auth-field">
        <label for="profil-avatar-input">Changer l'image de profil</label>
        <input id="profil-avatar-input" type="file" accept="image/*">
      </div>

      <div class="auth-field">
        <label for="profil-cur-pw">Mot de passe actuel (pour changer de mot de passe)</label>
        <input id="profil-cur-pw" type="password" autocomplete="current-password" placeholder="Laisser vide pour ne pas changer">
      </div>

      <div class="auth-field">
        <label for="profil-new-pw">Nouveau mot de passe</label>
        <input id="profil-new-pw" type="password" autocomplete="new-password" minlength="6" placeholder="6 caractères minimum">
      </div>

      <p id="profil-msg" class="auth-hint" role="status" aria-live="polite"></p>

      <div class="profil-actions">
        <button type="submit" class="auth-submit">Enregistrer</button>
        <button type="button" id="profil-logout" class="profil-logout">Se déconnecter</button>
      </div>
    </form>
  `;

  const renderAvatarInto = (el, user) => {
    if (!el || !user) return;
    el.replaceChildren();
    if (user.avatar) {
      const img = document.createElement("img");
      img.src = user.avatar;
      img.alt = `Avatar de ${user.username}`;
      el.append(img);
    } else {
      el.textContent = (user.username || "?").slice(0, 1).toUpperCase();
    }
  };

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
      navProfilBtn.innerHTML = `<span class="nav-profil-avatar" aria-hidden="true"></span><span>Profil</span>`;
      navProfilBtn.addEventListener("click", openProfileModal);
      li.append(navProfilBtn);
      navLinks.append(li);
    }
    if (currentUser) {
      renderAvatarInto(navProfilBtn.querySelector(".nav-profil-avatar"), currentUser);
      navProfilBtn.setAttribute("aria-label", `Ouvrir le profil de ${currentUser.username}`);
    }
  };

  const openProfileModal = async () => {
    if (!currentUser) return;
    try {
      const data = await apiFetch("/api/auth/me");
      currentUser = data.user;
    } catch {}
    renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), currentUser);
    profileDlg.querySelector("#profil-name-big").textContent = currentUser.username;
    profileDlg.querySelector("#profil-visit-count").textContent = String(currentUser.visit_count);
    profileDlg.querySelector("#profil-username").value = currentUser.username;
    profileDlg.querySelector("#profil-cur-pw").value = "";
    profileDlg.querySelector("#profil-new-pw").value = "";
    profileDlg.querySelector("#profil-avatar-input").value = "";
    profileDlg.querySelector("#profil-msg").textContent = "";
    profileAvatarData = null;
    profileDlg.showModal();
  };

  const unlockSite = (user) => {
    currentUser = user;
    document.documentElement.classList.remove("auth-locked");
    overlay.hidden = true;
    ensureNavProfileButton();
  };

  const lockSite = () => {
    currentUser = null;
    document.documentElement.classList.add("auth-locked");
    overlay.hidden = false;
    loadChallenge();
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
    const avatarInput = overlay.querySelector("#auth-avatar");
    const avatarPreview = overlay.querySelector("#auth-avatar-preview");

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

    /* Vérification disponibilité du pseudo en direct lors de l'inscription */
    let checkTimer = null;
    userInput.addEventListener("input", () => {
      clearTimeout(checkTimer);
      if (mode !== "register") { hintEl.textContent = ""; return; }
      const val = userInput.value.trim();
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

    avatarInput.addEventListener("change", async () => {
      const f = avatarInput.files?.[0];
      if (!f) { registerAvatarData = ""; avatarPreview.textContent = "?"; return; }
      try {
        registerAvatarData = await resizeImageToDataUrl(f);
        avatarPreview.replaceChildren();
        const img = document.createElement("img");
        img.src = registerAvatarData;
        img.alt = "Aperçu avatar";
        avatarPreview.append(img);
      } catch (e) {
        errEl.textContent = e.message;
      }
    });

    overlay.querySelector("#auth-refresh-bot").addEventListener("click", loadChallenge);

    overlay.querySelector("#auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      const human = overlay.querySelector("#auth-human").checked;
      if (!human) { errEl.textContent = "Coche la case « Je ne suis pas un robot »."; return; }

      const username = userInput.value.trim();
      const password = pwInput.value;
      const challenge_answer = overlay.querySelector("#auth-answer").value.trim();
      submitBtn.disabled = true;

      try {
        const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
        const payload = { username, password, challenge_id: challengeId, challenge_answer };
        if (mode === "register" && registerAvatarData) payload.avatar = registerAvatarData;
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

    /* Gestion de la modale Profil */
    profileDlg.querySelector("#profil-close").addEventListener("click", () => profileDlg.close());
    profileDlg.addEventListener("click", (e) => { if (e.target === profileDlg) profileDlg.close(); });

    profileDlg.querySelector("#profil-avatar-input").addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      const msg = profileDlg.querySelector("#profil-msg");
      if (!f) { profileAvatarData = null; return; }
      try {
        profileAvatarData = await resizeImageToDataUrl(f);
        renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), { username: currentUser.username, avatar: profileAvatarData });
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
      const body = { username: profileDlg.querySelector("#profil-username").value.trim() };
      if (profileAvatarData !== null) body.avatar = profileAvatarData;
      const curPw = profileDlg.querySelector("#profil-cur-pw").value;
      const newPw = profileDlg.querySelector("#profil-new-pw").value;
      if (newPw) { body.current_password = curPw; body.new_password = newPw; }

      try {
        const data = await apiFetch("/api/auth/profile", { method: "PATCH", body: JSON.stringify(body) });
        currentUser = data.user;
        profileAvatarData = null;
        renderAvatarInto(profileDlg.querySelector("#profil-avatar-big"), currentUser);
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

    /* Vérification de session au chargement */
    const token = getToken();
    if (!token) {
      lockSite();
      return;
    }

    const alreadyCounted = (() => { try { return Boolean(sessionStorage.getItem(VISIT_MARK)); } catch { return false; } })();
    const checkEndpoint = alreadyCounted ? "/api/auth/me" : "/api/auth/visit";
    const checkMethod = alreadyCounted ? "GET" : "POST";

    apiFetch(checkEndpoint, { method: checkMethod })
      .then((data) => {
        try { sessionStorage.setItem(VISIT_MARK, "1"); } catch {}
        unlockSite(data.user);
      })
      .catch(() => {
        setToken("");
        lockSite();
      });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUI);
  else initUI();
})();
