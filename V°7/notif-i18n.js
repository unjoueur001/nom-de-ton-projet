(() => {
  "use strict";

  const IS_BOT = /bot|crawler|spider|googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|lighthouse|pagespeed|headlesschrome|facebookexternalhit|twitterbot|discordbot/i.test(navigator.userAgent || "");
  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";
  const LANG_KEY = "portfolio-lang";
  const LAST_SEEN_KEY = "portfolio-notif-last-seen";

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  /* ========================================================================
   * 1. TRADUCTION AUTOMATIQUE (Langue navigateur -> Position supposée via fuseau)
   * ======================================================================== */
  const SUPPORTED_LANGS = ["fr", "en", "es", "de", "it", "pt", "ja"];
  const LANG_LABELS = {
    fr: "🇫🇷 FR",
    en: "🇬🇧 EN",
    es: "🇪🇸 ES",
    de: "🇩🇪 DE",
    it: "🇮🇹 IT",
    pt: "🇵🇹 PT",
    ja: "🇯🇵 JA"
  };

  /* Carte de secours par fuseau horaire (position supposée sans demander le GPS) */
  const TZ_TO_LANG = [
    [/^(Europe\/Paris|Europe\/Brussels|Europe\/Luxembourg|Europe\/Monaco|America\/Montreal|America\/Toronto|Africa\/Casablanca|Africa\/Algiers|Africa\/Tunis|Africa\/Dakar|Indian\/Reunion)/i, "fr"],
    [/^(Europe\/Madrid|Atlantic\/Canary|America\/Mexico|America\/Bogota|America\/Lima|America\/Santiago|America\/Argentina|America\/Caracas|America\/Havana|America\/Montevideo)/i, "es"],
    [/^(Europe\/Berlin|Europe\/Vienna|Europe\/Zurich)/i, "de"],
    [/^(Europe\/Rome|Europe\/Vatican|Europe\/San_Marino)/i, "it"],
    [/^(Europe\/Lisbon|Atlantic\/Azores|America\/Sao_Paulo|America\/Fortaleza|America\/Recife|America\/Bahia)/i, "pt"],
    [/^(Asia\/Tokyo)/i, "ja"],
    [/^(Europe\/London|Europe\/Dublin|America\/New_York|America\/Chicago|America\/Denver|America\/Los_Angeles|Australia\/|Pacific\/Auckland)/i, "en"]
  ];

  const detectLanguage = () => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    } catch {}

    /* Priorité 1 : langues du navigateur (meilleure précision que la seule géoloc) */
    const navLangs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ""];
    for (const raw of navLangs) {
      const code = String(raw || "").toLowerCase().split("-")[0];
      if (SUPPORTED_LANGS.includes(code)) return code;
    }

    /* Priorité 2 : position supposée via fuseau horaire */
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      for (const [re, code] of TZ_TO_LANG) {
        if (re.test(tz)) return code;
      }
    } catch {}

    return "fr";
  };

  /* Dictionnaire FR -> langues cibles (phrases & libellés exacts du site) */
  const DICT = {
    en: {
      "Portfolio": "Portfolio",
      "Galerie": "Gallery",
      "Publications": "Posts",
      "À propos": "About",
      "Aller au contenu principal": "Skip to main content",
      "Création & Jeux vidéo": "Creation & Video Games",
      "Portfolio de Unjoueur001": "Unjoueur001's Portfolio",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Welcome to Unjoueur001's portfolio — thanks for stopping by!",
      "Explorer le portfolio": "Explore portfolio",
      "Voir les publications": "View posts",
      "Pôles de projets": "Project areas",
      "Captures sélectionnées": "Selected shots",
      "% Indépendant": "% Independent",
      "Sélection": "Selection",
      "Projets & Réalisations": "Projects & Creations",
      "Photographie in-game": "In-game photography",
      "Galerie & Shaders": "Gallery & Shaders",
      "Découvrir la galerie →": "Explore gallery →",
      "Voir les publications →": "View posts →",
      "Maison du chat": "Cat's house",
      "VISITES": "VISITS",
      "compteur global": "global counter",
      "Boîte à conseils": "Suggestion box",
      "Crédits & Mentions": "Credits & Info",
      "Créateur du site": "Site creator",
      "Aide au code": "Coding help",
      "Mascotte interactive": "Interactive mascot",
      "Mon GitHub": "My GitHub",
      "Fichiers du site": "Site source files",
      "Période :": "Season:",
      "❄️ Hiver (Noël)": "❄️ Winter (Christmas)",
      "🌸 Printemps": "🌸 Spring",
      "☀️ Été": "☀️ Summer",
      "🍂 Automne": "🍂 Autumn",
      "Journal de bord": "Devlog",
      "Mes publications": "My posts",
      "Fil des publications": "Posts feed",
      "Publier un nouveau post": "Publish a new post",
      "Publier le post →": "Publish post →",
      "Notifications": "Notifications",
      "Activer les alertes": "Enable browser alerts",
      "Alertes activées ✓": "Alerts enabled ✓",
      "Alertes bloquées": "Alerts blocked",
      "Aucune notification pour le moment.": "No notifications yet.",
      "Envoyer une notification": "Send a notification",
      "Modifier la notification": "Edit notification",
      "Enregistrer": "Save",
      "Annuler": "Cancel",
      "Modifier": "Edit",
      "Supprimer": "Delete",
      "Fermer": "Close",
      "Ouvrir le lien ↗": "Open link ↗"
    },
    es: {
      "Portfolio": "Portafolio",
      "Galerie": "Galería",
      "Publications": "Publicaciones",
      "À propos": "Acerca de",
      "Création & Jeux vidéo": "Creación y Videojuegos",
      "Portfolio de Unjoueur001": "Portafolio de Unjoueur001",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Bienvenido al portafolio de Unjoueur001 — ¡gracias por visitarlo!",
      "Explorer le portfolio": "Explorar portafolio",
      "Voir les publications": "Ver publicaciones",
      "Pôles de projets": "Áreas de proyectos",
      "Captures sélectionnées": "Capturas seleccionadas",
      "% Indépendant": "% Independiente",
      "Sélection": "Selección",
      "Projets & Réalisations": "Proyectos y Creaciones",
      "Photographie in-game": "Fotografía in-game",
      "Galerie & Shaders": "Galería y Shaders",
      "Découvrir la galerie →": "Descubrir galería →",
      "Voir les publications →": "Ver publicaciones →",
      "Maison du chat": "Casa del gato",
      "VISITES": "VISITAS",
      "compteur global": "contador global",
      "Boîte à conseils": "Buzón de ideas",
      "Crédits & Mentions": "Créditos",
      "Créateur du site": "Creador del sitio",
      "Aide au code": "Ayuda de código",
      "Mascotte interactive": "Mascota interactiva",
      "Mon GitHub": "Mi GitHub",
      "Fichiers du site": "Archivos del sitio",
      "Période :": "Estación:",
      "❄️ Hiver (Noël)": "❄️ Invierno (Navidad)",
      "🌸 Printemps": "🌸 Primavera",
      "☀️ Été": "☀️ Verano",
      "🍂 Automne": "🍂 Otoño",
      "Journal de bord": "Diario",
      "Mes publications": "Mis publicaciones",
      "Fil des publications": "Publicaciones",
      "Publier un nouveau post": "Publicar nuevo post",
      "Publier le post →": "Publicar →",
      "Notifications": "Notificaciones",
      "Activer les alertes": "Activar alertas",
      "Alertes activées ✓": "Alertas activadas ✓",
      "Alertes bloquées": "Alertas bloqueadas",
      "Aucune notification pour le moment.": "No hay notificaciones por ahora.",
      "Envoyer une notification": "Enviar notificación",
      "Modifier la notification": "Editar notificación",
      "Enregistrer": "Guardar",
      "Annuler": "Cancelar",
      "Modifier": "Editar",
      "Supprimer": "Eliminar",
      "Fermer": "Cerrar",
      "Ouvrir le lien ↗": "Abrir enlace ↗"
    },
    de: {
      "Portfolio": "Portfolio",
      "Galerie": "Galerie",
      "Publications": "Beiträge",
      "À propos": "Über mich",
      "Création & Jeux vidéo": "Kreativität & Videospiele",
      "Portfolio de Unjoueur001": "Portfolio von Unjoueur001",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Willkommen im Portfolio von Unjoueur001 — danke fürs Vorbeischauen!",
      "Explorer le portfolio": "Portfolio entdecken",
      "Voir les publications": "Beiträge ansehen",
      "Pôles de projets": "Projektbereiche",
      "Captures sélectionnées": "Ausgewählte Screenshots",
      "% Indépendant": "% Unabhängig",
      "Sélection": "Auswahl",
      "Projets & Réalisations": "Projekte & Werke",
      "Photographie in-game": "In-Game-Fotografie",
      "Galerie & Shaders": "Galerie & Shader",
      "Découvrir la galerie →": "Galerie entdecken →",
      "Voir les publications →": "Beiträge ansehen →",
      "Maison du chat": "Katzenhaus",
      "VISITES": "BESUCHE",
      "compteur global": "Gesamtzähler",
      "Boîte à conseils": "Ideenbox",
      "Crédits & Mentions": "Credits & Hinweise",
      "Créateur du site": "Ersteller",
      "Aide au code": "Code-Hilfe",
      "Mascotte interactive": "Interaktives Maskottchen",
      "Mon GitHub": "Mein GitHub",
      "Fichiers du site": "Quellcode",
      "Période :": "Jahreszeit:",
      "❄️ Hiver (Noël)": "❄️ Winter (Weihnachten)",
      "🌸 Printemps": "🌸 Frühling",
      "☀️ Été": "☀️ Sommer",
      "🍂 Automne": "🍂 Herbst",
      "Journal de bord": "Tagebuch",
      "Mes publications": "Meine Beiträge",
      "Fil des publications": "Beitrags-Feed",
      "Notifications": "Benachrichtigungen",
      "Activer les alertes": "Alerts aktivieren",
      "Alertes activées ✓": "Alerts aktiv ✓",
      "Alertes bloquées": "Alerts blockiert",
      "Aucune notification pour le moment.": "Noch keine Benachrichtigungen.",
      "Envoyer une notification": "Benachrichtigung senden",
      "Modifier la notification": "Benachrichtigung bearbeiten",
      "Enregistrer": "Speichern",
      "Annuler": "Abbrechen",
      "Modifier": "Bearbeiten",
      "Supprimer": "Löschen",
      "Fermer": "Schließen",
      "Ouvrir le lien ↗": "Link öffnen ↗"
    },
    it: {
      "Portfolio": "Portfolio",
      "Galerie": "Galleria",
      "Publications": "Post",
      "À propos": "Info",
      "Création & Jeux vidéo": "Creazione e Videogiochi",
      "Portfolio de Unjoueur001": "Portfolio di Unjoueur001",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Benvenuto nel portfolio di Unjoueur001 — grazie per la visita!",
      "Explorer le portfolio": "Esplora portfolio",
      "Voir les publications": "Vedi i post",
      "Sélection": "Selezione",
      "Projets & Réalisations": "Progetti e Creazioni",
      "Galerie & Shaders": "Galleria e Shader",
      "Découvrir la galerie →": "Scopri la galleria →",
      "Voir les publications →": "Vedi i post →",
      "Maison du chat": "Casa del gatto",
      "VISITES": "VISITE",
      "compteur global": "contatore globale",
      "Boîte à conseils": "Casella consigli",
      "Crédits & Mentions": "Crediti",
      "Période :": "Stagione:",
      "❄️ Hiver (Noël)": "❄️ Inverno (Natale)",
      "🌸 Printemps": "🌸 Primavera",
      "☀️ Été": "☀️ Estate",
      "🍂 Automne": "🍂 Autunno",
      "Mes publications": "I miei post",
      "Notifications": "Notifiche",
      "Activer les alertes": "Attiva avvisi",
      "Alertes activées ✓": "Avvisi attivi ✓",
      "Alertes bloquées": "Avvisi bloccati",
      "Aucune notification pour le moment.": "Nessuna notifica al momento.",
      "Envoyer une notification": "Invia notifica",
      "Modifier la notification": "Modifica notifica",
      "Enregistrer": "Salva",
      "Annuler": "Annulla",
      "Modifier": "Modifica",
      "Supprimer": "Elimina",
      "Fermer": "Chiudi",
      "Ouvrir le lien ↗": "Apri link ↗"
    },
    pt: {
      "Portfolio": "Portfólio",
      "Galerie": "Galeria",
      "Publications": "Publicações",
      "À propos": "Sobre",
      "Création & Jeux vidéo": "Criação e Jogos",
      "Portfolio de Unjoueur001": "Portfólio de Unjoueur001",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Bem-vindo ao portfólio de Unjoueur001 — obrigado por visitar!",
      "Explorer le portfolio": "Explorar portfólio",
      "Voir les publications": "Ver publicações",
      "Sélection": "Seleção",
      "Projets & Réalisations": "Projetos e Criações",
      "Galerie & Shaders": "Galeria e Shaders",
      "Découvrir la galerie →": "Explorar galeria →",
      "Voir les publications →": "Ver publicações →",
      "Maison du chat": "Casa do gato",
      "VISITES": "VISITAS",
      "compteur global": "contador global",
      "Boîte à conseils": "Caixa de ideias",
      "Crédits & Mentions": "Créditos",
      "Période :": "Estação:",
      "❄️ Hiver (Noël)": "❄️ Inverno (Natal)",
      "🌸 Printemps": "🌸 Primavera",
      "☀️ Été": "☀️ Verão",
      "🍂 Automne": "🍂 Outono",
      "Mes publications": "Minhas publicações",
      "Notifications": "Notificações",
      "Activer les alertes": "Ativar alertas",
      "Alertes activées ✓": "Alertas ativos ✓",
      "Alertes bloquées": "Alertas bloqueados",
      "Aucune notification pour le moment.": "Nenhuma notificação por enquanto.",
      "Envoyer une notification": "Enviar notificação",
      "Modifier la notification": "Editar notificação",
      "Enregistrer": "Salvar",
      "Annuler": "Cancelar",
      "Modifier": "Editar",
      "Supprimer": "Excluir",
      "Fermer": "Fechar",
      "Ouvrir le lien ↗": "Abrir link ↗"
    },
    ja: {
      "Portfolio": "ポートフォリオ",
      "Galerie": "ギャラリー",
      "Publications": "投稿",
      "À propos": "プロフィール",
      "Création & Jeux vidéo": "クリエイション＆ゲーム",
      "Portfolio de Unjoueur001": "Unjoueur001 のポートフォリオ",
      "Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !": "Unjoueur001 のポートフォリオへようこそ！",
      "Explorer le portfolio": "ポートフォリオを見る",
      "Voir les publications": "投稿を見る",
      "Sélection": "ピックアップ",
      "Projets & Réalisations": "プロジェクト＆作品",
      "Galerie & Shaders": "ギャラリー＆シェーダー",
      "Découvrir la galerie →": "ギャラリーを見る →",
      "Voir les publications →": "投稿を見る →",
      "Maison du chat": "ネコの家",
      "VISITES": "訪問数",
      "compteur global": "合計カウンター",
      "Boîte à conseils": "目安箱",
      "Crédits & Mentions": "クレジット",
      "Période :": "季節:",
      "❄️ Hiver (Noël)": "❄️ 冬 (クリスマス)",
      "🌸 Printemps": "🌸 春",
      "☀️ Été": "☀️ 夏",
      "🍂 Automne": "🍂 秋",
      "Mes publications": "投稿一覧",
      "Notifications": "お知らせ",
      "Activer les alertes": "通知をオンにする",
      "Alertes activées ✓": "通知オン ✓",
      "Alertes bloquées": "通知ブロック中",
      "Aucune notification pour le moment.": "お知らせはまだありません。",
      "Envoyer une notification": "お知らせを送信",
      "Modifier la notification": "お知らせを編集",
      "Enregistrer": "保存",
      "Annuler": "キャンセル",
      "Modifier": "編集",
      "Supprimer": "削除",
      "Fermer": "閉じる",
      "Ouvrir le lien ↗": "リンクを開く ↗"
    }
  };

  let currentLang = IS_BOT ? "fr" : detectLanguage();
  const originalTexts = new WeakMap();

  const tr = (frText) => {
    if (currentLang === "fr") return frText;
    return DICT[currentLang]?.[frText] || frText;
  };

  const TRANSLATABLE_SELECTORS = [
    ".skip-link",
    ".nav-links a",
    ".hero-badge",
    ".hero h1",
    ".hero-subtitle",
    ".hero-actions .btn",
    ".stat span",
    ".section-tag",
    ".section-header h2",
    ".projet-card .etiquette",
    ".projet-card h3",
    ".projet-card .btn",
    ".page-header h1",
    ".feed-header h2",
    ".cabane-etiquette",
    ".panneau-titre",
    ".panneau-pied",
    ".boite-etiquette",
    ".credits h2",
    ".credits li > span",
    ".saison-label",
    ".saison-btn",
    "#studio-titre",
    "#studio-submit",
    "[data-i18n]"
  ].join(", ");

  const applyLanguage = (lang) => {
    currentLang = SUPPORTED_LANGS.includes(lang) ? lang : "fr";
    document.documentElement.lang = currentLang;

    document.querySelectorAll(TRANSLATABLE_SELECTORS).forEach((node) => {
      if (!originalTexts.has(node)) {
        const key = node.dataset.i18n || node.textContent.trim();
        originalTexts.set(node, key);
      }
      const base = originalTexts.get(node);
      if (!base) return;
      node.textContent = tr(base);
    });
  };

  /* ========================================================================
   * 2. INTERFACE BARRE DE NAVIGATION (Sélecteur langue + Cloche notifications)
   * ======================================================================== */
  const navInner = document.querySelector(".nav-inner");
  let bellBtn = null;
  let badgeEl = null;
  let langSelect = null;

  if (navInner && !IS_BOT) {
    const tools = document.createElement("div");
    tools.className = "nav-tools";

    langSelect = document.createElement("select");
    langSelect.id = "lang-switcher";
    langSelect.className = "lang-switcher";
    langSelect.setAttribute("aria-label", "Choisir la langue du site");
    SUPPORTED_LANGS.forEach((code) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = LANG_LABELS[code];
      langSelect.appendChild(opt);
    });
    langSelect.value = currentLang;
    langSelect.addEventListener("change", () => {
      const chosen = langSelect.value;
      try { localStorage.setItem(LANG_KEY, chosen); } catch {}
      applyLanguage(chosen);
      renderNotifList();
      syncPermissionButton();
    });

    bellBtn = document.createElement("button");
    bellBtn.type = "button";
    bellBtn.id = "notif-bell-btn";
    bellBtn.className = "notif-bell-btn";
    bellBtn.setAttribute("aria-label", "Ouvrir les notifications");
    bellBtn.setAttribute("aria-haspopup", "dialog");
    bellBtn.innerHTML = `<span aria-hidden="true">🔔</span><span id="notif-badge" class="notif-badge" hidden>0</span>`;
    badgeEl = bellBtn.querySelector("#notif-badge");

    tools.append(langSelect, bellBtn);
    navInner.appendChild(tools);
  }

  /* ========================================================================
   * 3. PANNEAU DE NOTIFICATIONS + ÉDITION ADMIN (Unjoueur001)
   * ======================================================================== */
  const dialog = document.createElement("dialog");
  dialog.id = "notif-dialog";
  dialog.className = "notif-dialog";
  dialog.setAttribute("aria-labelledby", "notif-dialog-titre");
  dialog.innerHTML = `
    <div class="notif-head">
      <h2 id="notif-dialog-titre" data-i18n="Notifications">Notifications</h2>
      <div class="notif-head-actions">
        <button type="button" id="notif-perm-btn" class="notif-perm-btn"></button>
        <button type="button" id="notif-close-btn" class="cookie-close" aria-label="Fermer">✕</button>
      </div>
    </div>

    <form id="notif-admin-form" class="notif-admin-form" hidden>
      <div class="notif-admin-head">
        <strong id="notif-form-heading" data-i18n="Envoyer une notification">Envoyer une notification</strong>
        <button type="button" id="notif-edit-cancel" class="notif-cancel-btn" hidden data-i18n="Annuler">Annuler</button>
      </div>
      <input id="notif-input-title" type="text" maxlength="120" required placeholder="Titre de la notification">
      <textarea id="notif-input-msg" rows="3" maxlength="600" required placeholder="Message à envoyer aux visiteurs..."></textarea>
      <input id="notif-input-link" type="text" maxlength="500" placeholder="Lien optionnel (ex: projet2.html ou https://...)">
      <div class="notif-admin-foot">
        <span id="notif-admin-status" class="studio-status" role="status" aria-live="polite"></span>
        <button type="submit" id="notif-submit-btn" class="btn btn-primary" data-i18n="Envoyer une notification">Envoyer une notification</button>
      </div>
    </form>

    <div id="notif-list" class="notif-list" aria-live="polite"></div>
  `;
  document.body.appendChild(dialog);

  const toastBox = document.createElement("div");
  toastBox.className = "notif-toast-box";
  toastBox.setAttribute("aria-live", "polite");
  document.body.appendChild(toastBox);

  const permBtn = dialog.querySelector("#notif-perm-btn");
  const closeBtn = dialog.querySelector("#notif-close-btn");
  const adminForm = dialog.querySelector("#notif-admin-form");
  const formHeading = dialog.querySelector("#notif-form-heading");
  const cancelEditBtn = dialog.querySelector("#notif-edit-cancel");
  const inTitle = dialog.querySelector("#notif-input-title");
  const inMsg = dialog.querySelector("#notif-input-msg");
  const inLink = dialog.querySelector("#notif-input-link");
  const adminStatus = dialog.querySelector("#notif-admin-status");
  const submitNotifBtn = dialog.querySelector("#notif-submit-btn");
  const notifListEl = dialog.querySelector("#notif-list");

  let notifications = [];
  let editingId = null;

  const getLastSeen = () => {
    try { return Number(localStorage.getItem(LAST_SEEN_KEY) || "0") || 0; } catch { return 0; }
  };
  const setLastSeen = (ts) => {
    try { localStorage.setItem(LAST_SEEN_KEY, String(ts)); } catch {}
  };

  const formatDate = (ts) => {
    const d = new Date(Number(ts || 0) * 1000);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(currentLang, { dateStyle: "medium", timeStyle: "short" }).format(d);
  };

  const syncAdminForm = (user) => {
    const admin = isAdmin(user);
    if (adminForm) adminForm.hidden = !admin;
    renderNotifList();
  };

  const syncPermissionButton = () => {
    if (!permBtn) return;
    if (!("Notification" in window)) {
      permBtn.hidden = true;
      return;
    }
    permBtn.hidden = false;
    if (Notification.permission === "granted") {
      permBtn.textContent = tr("Alertes activées ✓");
      permBtn.disabled = true;
      permBtn.dataset.state = "granted";
    } else if (Notification.permission === "denied") {
      permBtn.textContent = tr("Alertes bloquées");
      permBtn.disabled = true;
      permBtn.dataset.state = "denied";
    } else {
      permBtn.textContent = tr("Activer les alertes");
      permBtn.disabled = false;
      permBtn.dataset.state = "default";
    }
  };

  permBtn?.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    try {
      const res = await Notification.requestPermission();
      syncPermissionButton();
      if (res === "granted") {
        new Notification("Portfolio de Unjoueur001", {
          body: tr("Alertes activées ✓"),
          icon: "favicon.png"
        });
      }
    } catch {}
  });

  const resetEditMode = () => {
    editingId = null;
    adminForm?.reset();
    if (formHeading) {
      formHeading.dataset.i18n = "Envoyer une notification";
      formHeading.textContent = tr("Envoyer une notification");
    }
    if (submitNotifBtn) {
      submitNotifBtn.dataset.i18n = "Envoyer une notification";
      submitNotifBtn.textContent = tr("Envoyer une notification");
    }
    if (cancelEditBtn) cancelEditBtn.hidden = true;
  };

  const startEditMode = (n) => {
    editingId = n.id;
    if (inTitle) inTitle.value = n.title || "";
    if (inMsg) inMsg.value = n.message || "";
    if (inLink) inLink.value = n.link || "";
    if (formHeading) {
      formHeading.dataset.i18n = "Modifier la notification";
      formHeading.textContent = tr("Modifier la notification");
    }
    if (submitNotifBtn) {
      submitNotifBtn.dataset.i18n = "Enregistrer";
      submitNotifBtn.textContent = tr("Enregistrer");
    }
    if (cancelEditBtn) cancelEditBtn.hidden = false;
    inTitle?.focus();
  };

  cancelEditBtn?.addEventListener("click", () => {
    resetEditMode();
    if (adminStatus) adminStatus.textContent = "";
  });

  adminForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = inTitle?.value.trim() || "";
    const message = inMsg?.value.trim() || "";
    const link = inLink?.value.trim() || "";
    if (!title || !message) return;

    if (submitNotifBtn) submitNotifBtn.disabled = true;
    if (adminStatus) { adminStatus.textContent = "…"; adminStatus.dataset.error = "false"; }

    const isEditing = editingId !== null;
    const url = isEditing ? `${API_BASE}/api/notifications/${editingId}` : `${API_BASE}/api/notifications`;
    const method = isEditing ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title, message, link })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);

      resetEditMode();
      if (adminStatus) {
        adminStatus.textContent = isEditing ? "Notification modifiée !" : "Notification envoyée !";
        adminStatus.dataset.error = "false";
      }
      await fetchNotifications(false);
    } catch (err) {
      if (adminStatus) { adminStatus.textContent = err.message; adminStatus.dataset.error = "true"; }
    } finally {
      if (submitNotifBtn) submitNotifBtn.disabled = false;
    }
  });

  const showToast = (n) => {
    const toast = document.createElement("div");
    toast.className = "notif-toast";
    const strong = document.createElement("strong");
    strong.textContent = `🔔 ${n.title || ""}`;
    const p = document.createElement("p");
    p.textContent = n.message || "";
    toast.append(strong, p);
    toast.addEventListener("click", () => {
      toast.remove();
      openNotifDialog();
    });
    toastBox.appendChild(toast);
    setTimeout(() => toast.remove(), 6500);
  };

  const renderNotifList = () => {
    if (!notifListEl) return;
    notifListEl.replaceChildren();
    if (!notifications.length) {
      const empty = document.createElement("p");
      empty.className = "notif-empty";
      empty.textContent = tr("Aucune notification pour le moment.");
      notifListEl.appendChild(empty);
      return;
    }

    const admin = isAdmin(getCurrentUser());
    notifications.forEach((n) => {
      const item = document.createElement("article");
      item.className = "notif-item";

      const top = document.createElement("div");
      top.className = "notif-item-top";
      const h3 = document.createElement("h3");
      h3.textContent = n.title;
      const time = document.createElement("time");
      time.textContent = formatDate(n.updated_at || n.created_at);
      top.append(h3, time);

      const p = document.createElement("p");
      p.textContent = n.message;

      item.append(top, p);

      const foot = document.createElement("div");
      foot.className = "notif-item-foot";

      if (n.link) {
        const a = document.createElement("a");
        a.className = "notif-link";
        a.href = n.link;
        if (n.link.startsWith("http")) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        a.textContent = tr("Ouvrir le lien ↗");
        foot.appendChild(a);
      }

      if (admin) {
        const actions = document.createElement("div");
        actions.className = "notif-item-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "notif-edit-btn";
        editBtn.textContent = `✏️ ${tr("Modifier")}`;
        editBtn.addEventListener("click", () => startEditMode(n));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "notif-del-btn";
        delBtn.textContent = `🗑️ ${tr("Supprimer")}`;
        delBtn.addEventListener("click", async () => {
          if (!confirm(`Supprimer la notification « ${n.title} » ?`)) return;
          try {
            const res = await fetch(`${API_BASE}/api/notifications/${n.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${getToken()}` }
            });
            if (!res.ok) throw new Error("Suppression refusée.");
            if (editingId === n.id) resetEditMode();
            await fetchNotifications(false);
          } catch (err) {
            alert(err.message);
          }
        });

        actions.append(editBtn, delBtn);
        foot.appendChild(actions);
      }

      if (foot.childElementCount) item.appendChild(foot);
      notifListEl.appendChild(item);
    });
  };

  const updateBadge = () => {
    if (!badgeEl) return;
    const lastSeen = getLastSeen();
    const unread = notifications.filter((n) => (n.updated_at || n.created_at || 0) > lastSeen).length;
    badgeEl.textContent = unread > 9 ? "9+" : String(unread);
    badgeEl.hidden = unread === 0;
  };

  let initialized = false;
  let notifLoading = true;

  const renderNotifLoading = () => {
    if (!notifListEl) return;
    notifListEl.innerHTML = `<div class="api-loader"><span class="api-spinner" aria-hidden="true"></span><span class="api-loader-text">Chargement des notifications…</span></div>`;
  };

  const fetchNotifications = async (allowAlert = true) => {
    notifLoading = true;
    if (dialog.open && !initialized) renderNotifLoading();
    try {
      const res = await fetch(`${API_BASE}/api/notifications`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.notifications)) return;

      const prevLatest = notifications.reduce((m, n) => Math.max(m, n.updated_at || n.created_at || 0), getLastSeen());
      notifications = data.notifications;

      const fresh = notifications.filter((n) => (n.updated_at || n.created_at || 0) > prevLatest);
      if (allowAlert && fresh.length && !dialog.open) {
        const latest = fresh[0];
        if ("Notification" in window && Notification.permission === "granted") {
          const osNotif = new Notification(latest.title, {
            body: latest.message,
            icon: "favicon.png"
          });
          osNotif.onclick = () => {
            window.focus();
            if (latest.link) window.location.href = latest.link;
            else openNotifDialog();
          };
        } else if (initialized) {
          showToast(latest);
        }
      }

      initialized = true;
      updateBadge();
      if (dialog.open) renderNotifList();
    } catch {
      if (dialog.open && !initialized) renderNotifList();
    } finally {
      notifLoading = false;
    }
  };

  const openNotifDialog = () => {
    syncPermissionButton();
    syncAdminForm(getCurrentUser());
    if (!initialized && notifLoading) renderNotifLoading();
    else renderNotifList();
    if (!dialog.open) dialog.showModal();
    const latestTs = notifications.reduce((m, n) => Math.max(m, n.updated_at || n.created_at || 0), Math.floor(Date.now() / 1000));
    setLastSeen(latestTs);
    updateBadge();
  };

  bellBtn?.addEventListener("click", openNotifDialog);
  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  /* ========================================================================
   * 4. BOÎTE À CONSEILS : CHOIX PRIVÉ (SEUL UNJOUEUR001 LIT) / PUBLIC (GITHUB)
   * ======================================================================== */
  const courrierDialog = document.getElementById("courrier");
  if (courrierDialog) {
    const tabs = courrierDialog.querySelectorAll(".courrier-tab");
    const panels = courrierDialog.querySelectorAll(".courrier-panel");
    const privateForm = courrierDialog.querySelector("#courrier-private-form");
    const senderInput = courrierDialog.querySelector("#courrier-sender");
    const msgInput = courrierDialog.querySelector("#courrier-message");
    const privateStatus = courrierDialog.querySelector("#courrier-private-status");
    const privateSubmit = courrierDialog.querySelector("#courrier-private-submit");
    const adminInbox = courrierDialog.querySelector("#courrier-admin-inbox");
    const inboxList = courrierDialog.querySelector("#courrier-inbox-list");

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.courrierMode;
        tabs.forEach((t) => {
          const active = t.dataset.courrierMode === mode;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        panels.forEach((p) => {
          p.hidden = p.dataset.courrierPanel !== mode;
        });
      });
    });

    courrierDialog.querySelectorAll(".courrier-close-alt").forEach((btn) => {
      btn.addEventListener("click", () => courrierDialog.close());
    });

    const loadAdminInbox = async () => {
      if (!adminInbox || !inboxList) return;
      const user = getCurrentUser();
      if (!isAdmin(user)) {
        adminInbox.hidden = true;
        return;
      }
      adminInbox.hidden = false;
      inboxList.innerHTML = `<div class="api-loader"><span class="api-spinner" aria-hidden="true"></span><span class="api-loader-text">Chargement des messages privés…</span></div>`;
      try {
        const res = await fetch(`${API_BASE}/api/feedback`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${getToken()}` }
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        const msgs = Array.isArray(data.messages) ? data.messages : [];
        inboxList.replaceChildren();
        if (!msgs.length) {
          const empty = document.createElement("p");
          empty.className = "notif-empty";
          empty.textContent = "Aucun message privé reçu pour le moment.";
          inboxList.appendChild(empty);
          return;
        }
        msgs.forEach((m) => {
          const item = document.createElement("article");
          item.className = "notif-item";
          const top = document.createElement("div");
          top.className = "notif-item-top";
          const h4 = document.createElement("h3");
          h4.textContent = `🔒 ${m.sender || "Anonyme"}`;
          const time = document.createElement("time");
          time.textContent = formatDate(m.created_at);
          top.append(h4, time);
          const p = document.createElement("p");
          p.textContent = m.message;
          const foot = document.createElement("div");
          foot.className = "notif-item-foot";
          const del = document.createElement("button");
          del.type = "button";
          del.className = "notif-del-btn";
          del.textContent = "🗑️ Supprimer";
          del.addEventListener("click", async () => {
            if (!confirm("Supprimer ce message privé ?")) return;
            const r = await fetch(`${API_BASE}/api/feedback/${m.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${getToken()}` }
            });
            if (r.ok) loadAdminInbox();
          });
          foot.appendChild(del);
          item.append(top, p, foot);
          inboxList.appendChild(item);
        });
      } catch {
        inboxList.innerHTML = `<p class="notif-empty">Impossible de charger les messages privés.</p>`;
      }
    };

    document.getElementById("boite")?.addEventListener("click", () => {
      const user = getCurrentUser();
      if (senderInput && !senderInput.value && user?.username) {
        senderInput.value = user.username;
      }
      if (privateStatus) privateStatus.textContent = "";
      loadAdminInbox();
    });

    privateForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = msgInput?.value.trim() || "";
      const sender = senderInput?.value.trim() || "Anonyme";
      if (!message) return;

      if (privateSubmit) privateSubmit.disabled = true;
      if (privateStatus) {
        privateStatus.textContent = "Envoi en cours (réveil du serveur si besoin)…";
        privateStatus.dataset.error = "false";
      }

      try {
        const res = await fetch(`${API_BASE}/api/feedback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sender, message })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);
        if (msgInput) msgInput.value = "";
        if (privateStatus) {
          privateStatus.textContent = "Message privé envoyé à Unjoueur001 !";
          privateStatus.dataset.error = "false";
        }
        if (isAdmin(getCurrentUser())) loadAdminInbox();
      } catch (err) {
        if (privateStatus) {
          privateStatus.textContent = err.message || "Erreur lors de l'envoi.";
          privateStatus.dataset.error = "true";
        }
      } finally {
        if (privateSubmit) privateSubmit.disabled = false;
      }
    });
  }

  document.addEventListener("auth:change", (e) => {
    syncAdminForm(e.detail?.user || null);
  });

  if (!IS_BOT) {
    applyLanguage(currentLang);
    syncPermissionButton();
    syncAdminForm(getCurrentUser());
    fetchNotifications(true);
    setInterval(() => {
      if (document.visibilityState === "visible") fetchNotifications(true);
    }, 60_000);
  }
})();
