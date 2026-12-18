(() => {
  "use strict";

  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";

  const builderEl = document.getElementById("p3-builder");
  const canvasEl = document.getElementById("p3-canvas");
  const saveStatusEl = document.getElementById("p3-save-status");
  const inspectorEl = document.getElementById("p3-inspector");
  const inspLabel = document.getElementById("p3-insp-label");

  if (!canvasEl) return;

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  const fTitle = document.getElementById("p3-field-title");
  const fText = document.getElementById("p3-field-text");
  const fUrl = document.getElementById("p3-field-url");
  const fImg = document.getElementById("p3-field-image");

  const inTitle = document.getElementById("p3-in-title");
  const inText = document.getElementById("p3-in-text");
  const inUrl = document.getElementById("p3-in-url");
  const inImgFile = document.getElementById("p3-in-img-file");
  const inWidth = document.getElementById("p3-in-width");
  const inHeight = document.getElementById("p3-in-height");
  const heightVal = document.getElementById("p3-height-val");
  const inSize = document.getElementById("p3-in-size");
  const inAlign = document.getElementById("p3-in-align");
  const inStyle = document.getElementById("p3-in-style");
  const inFont = document.getElementById("p3-in-font");
  const inAnim = document.getElementById("p3-in-anim");
  const inBg = document.getElementById("p3-in-bg");
  const inFg = document.getElementById("p3-in-fg");

  let blocks = [];
  let selectedId = null;
  let saveTimer = 0;

  const newId = () => "b_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);

  const createDefaultBlock = (type) => {
    const base = {
      id: newId(),
      type,
      title: "",
      text: "",
      url: "",
      image: "",
      width: type === "card" ? "md" : "full",
      height: 0,
      size: "md",
      align: "left",
      style: "classic",
      font: "default",
      anim: "none",
      bg: "#ffffff",
      fg: "#15241e"
    };
    if (type === "text") {
      base.title = "Mon titre";
      base.text = "Clique ici pour écrire ton texte et personnaliser ce bloc.";
    } else if (type === "card") {
      base.title = "Ma carte";
      base.text = "Tu peux changer sa taille, sa couleur, sa police, son style (ex. 16-bit) et son animation !";
    } else if (type === "image") {
      base.title = "Ma photo";
      base.width = "md";
    } else if (type === "button") {
      base.title = "Mon bouton →";
      base.url = "https://github.com/unjoueur001/";
      base.width = "sm";
      base.align = "center";
      base.bg = "#227c5c";
      base.fg = "#ffffff";
    }
    return base;
  };

  const setSaveStatus = (msg, isError = false) => {
    if (!saveStatusEl) return;
    saveStatusEl.textContent = msg;
    saveStatusEl.dataset.error = isError ? "true" : "false";
  };

  const scheduleAutoSave = () => {
    if (!isAdmin(getCurrentUser())) return;
    clearTimeout(saveTimer);
    setSaveStatus("Enregistrement…");
    saveTimer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/pages/projet3`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`
          },
          body: JSON.stringify({ blocks })
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.detail || `Erreur ${res.status}`);
        }
        setSaveStatus("Sauvegardé automatiquement ✓");
      } catch (err) {
        setSaveStatus(err.message || "Erreur de sauvegarde", true);
      }
    }, 650);
  };

  const compressImg = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Lecture impossible"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Image invalide"));
      img.onload = () => {
        const MAX_W = 1200;
        const scale = img.width > MAX_W ? MAX_W / img.width : 1;
        const cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.width * scale));
        cv.height = Math.max(1, Math.round(img.height * scale));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        let out = cv.toDataURL("image/webp", 0.82);
        if (!out.startsWith("data:image/webp")) out = cv.toDataURL("image/jpeg", 0.84);
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  const getSelected = () => blocks.find((b) => b.id === selectedId) || null;

  const syncInspector = () => {
    const admin = isAdmin(getCurrentUser());
    if (builderEl) builderEl.hidden = !admin;
    const b = admin ? getSelected() : null;
    if (!inspectorEl) return;
    inspectorEl.hidden = !b;
    if (!b) return;

    const names = { text: "Bloc Texte", card: "Bloc Carte", image: "Bloc Image", button: "Bloc Bouton", divider: "Séparateur" };
    if (inspLabel) inspLabel.textContent = `Modifier : ${names[b.type] || "Bloc"}`;

    if (fTitle) fTitle.hidden = b.type === "divider";
    if (fText) fText.hidden = b.type === "divider" || b.type === "button" || b.type === "image";
    if (fUrl) fUrl.hidden = b.type !== "button";
    if (fImg) fImg.hidden = b.type !== "image";

    if (inTitle) inTitle.value = b.title || "";
    if (inText) inText.value = b.text || "";
    if (inUrl) inUrl.value = b.url || "";
    if (inWidth) inWidth.value = b.width || "full";
    if (inHeight) inHeight.value = String(b.height || 0);
    if (heightVal) heightVal.textContent = b.height ? `${b.height} px` : "Auto";
    if (inSize) inSize.value = b.size || "md";
    if (inAlign) inAlign.value = b.align || "left";
    if (inStyle) inStyle.value = b.style || "classic";
    if (inFont) inFont.value = b.font || "default";
    if (inAnim) inAnim.value = b.anim || "none";
    if (inBg) inBg.value = /^#[0-9a-fA-F]{6}$/.test(b.bg || "") ? b.bg : "#ffffff";
    if (inFg) inFg.value = /^#[0-9a-fA-F]{6}$/.test(b.fg || "") ? b.fg : "#15241e";
  };

  const renderBlocks = () => {
    const admin = isAdmin(getCurrentUser());
    canvasEl.replaceChildren();

    if (!blocks.length) {
      const empty = document.createElement("p");
      empty.className = "posts-empty p3-empty";
      empty.textContent = admin
        ? "Ta page 3 est vide ! Clique sur « + 📝 Texte », « + 🧱 Carte » ou « + 🖼️ Image » ci-dessus pour poser ton premier bloc."
        : "Aucun contenu pour le moment.";
      canvasEl.appendChild(empty);
      return;
    }

    blocks.forEach((b) => {
      const node = document.createElement("div");
      node.className = "p3-block";
      node.dataset.blockId = b.id;
      node.dataset.type = b.type;
      node.dataset.width = b.width || "full";
      node.dataset.size = b.size || "md";
      node.dataset.align = b.align || "left";
      node.dataset.cardStyle = b.style || "classic";
      node.dataset.font = b.font || "default";
      node.dataset.anim = b.anim || "none";
      if (admin && b.id === selectedId) node.classList.add("p3-selected");
      if (admin) node.classList.add("p3-editable");

      if (b.height > 0) node.style.minHeight = `${b.height}px`;
      if (b.type !== "divider") {
        if (b.bg && !["minecraft", "neon", "glass", "parchment"].includes(b.style)) {
          node.style.backgroundColor = b.bg;
        }
        if (b.fg && !["minecraft", "neon"].includes(b.style)) {
          node.style.color = b.fg;
        }
      }

      if (b.type === "divider") {
        const hr = document.createElement("hr");
        hr.className = "p3-hr";
        if (b.fg) hr.style.borderColor = b.fg;
        node.appendChild(hr);
      } else if (b.type === "button") {
        const a = document.createElement("a");
        a.className = "p3-link-btn";
        a.textContent = b.title || "Bouton";
        a.href = (b.url && (b.url.startsWith("http://") || b.url.startsWith("https://"))) ? b.url : "#";
        if (a.href !== "#") { a.target = "_blank"; a.rel = "noopener noreferrer"; }
        if (admin) a.addEventListener("click", (e) => e.preventDefault());
        node.appendChild(a);
      } else if (b.type === "image") {
        if (b.image) {
          const img = document.createElement("img");
          img.className = "p3-img";
          img.src = b.image;
          img.alt = b.title || "Image";
          node.appendChild(img);
        } else {
          const ph = document.createElement("div");
          ph.className = "p3-img-placeholder";
          ph.textContent = "🖼️ Clique sur ce bloc pour choisir une image";
          node.appendChild(ph);
        }
        if (b.title) {
          const cap = document.createElement("p");
          cap.className = "p3-img-cap";
          cap.textContent = b.title;
          node.appendChild(cap);
        }
      } else {
        if (b.title) {
          const h = document.createElement("h2");
          h.className = "p3-block-title";
          h.textContent = b.title;
          node.appendChild(h);
        }
        if (b.text) {
          const p = document.createElement("p");
          p.className = "p3-block-text";
          p.textContent = b.text;
          node.appendChild(p);
        }
      }

      if (admin) {
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          selectedId = b.id;
          renderBlocks();
          syncInspector();
        });
      }

      canvasEl.appendChild(node);
    });
  };

  /* Ajout de nouveaux blocs */
  document.querySelectorAll("[data-add-block]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isAdmin(getCurrentUser())) return;
      const b = createDefaultBlock(btn.dataset.addBlock);
      blocks.push(b);
      selectedId = b.id;
      renderBlocks();
      syncInspector();
      scheduleAutoSave();
    });
  });

  /* Liaisons de l'inspecteur */
  const bindProp = (el, key, transform = (v) => v) => {
    const handler = () => {
      const b = getSelected();
      if (!b) return;
      b[key] = transform(el.value);
      if (key === "height" && heightVal) heightVal.textContent = b.height ? `${b.height} px` : "Auto";
      renderBlocks();
      scheduleAutoSave();
    };
    el?.addEventListener("input", handler);
    el?.addEventListener("change", handler);
  };

  bindProp(inTitle, "title");
  bindProp(inText, "text");
  bindProp(inUrl, "url");
  bindProp(inWidth, "width");
  bindProp(inHeight, "height", (v) => Number(v) || 0);
  bindProp(inSize, "size");
  bindProp(inAlign, "align");
  bindProp(inStyle, "style");
  bindProp(inFont, "font");
  bindProp(inAnim, "anim");
  bindProp(inBg, "bg");
  bindProp(inFg, "fg");

  inImgFile?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    const b = getSelected();
    if (!file || !b) return;
    setSaveStatus("Optimisation de l'image…");
    try {
      b.image = await compressImg(file);
      renderBlocks();
      scheduleAutoSave();
    } catch (err) {
      setSaveStatus(err.message, true);
    }
    e.target.value = "";
  });

  /* Monter / descendre / dupliquer / supprimer */
  document.getElementById("p3-move-up")?.addEventListener("click", () => {
    const i = blocks.findIndex((b) => b.id === selectedId);
    if (i <= 0) return;
    [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]];
    renderBlocks();
    scheduleAutoSave();
  });

  document.getElementById("p3-move-down")?.addEventListener("click", () => {
    const i = blocks.findIndex((b) => b.id === selectedId);
    if (i < 0 || i >= blocks.length - 1) return;
    [blocks[i], blocks[i + 1]] = [blocks[i + 1], blocks[i]];
    renderBlocks();
    scheduleAutoSave();
  });

  document.getElementById("p3-dup")?.addEventListener("click", () => {
    const i = blocks.findIndex((b) => b.id === selectedId);
    if (i < 0) return;
    const copy = { ...blocks[i], id: newId() };
    blocks.splice(i + 1, 0, copy);
    selectedId = copy.id;
    renderBlocks();
    syncInspector();
    scheduleAutoSave();
  });

  document.getElementById("p3-del")?.addEventListener("click", () => {
    const i = blocks.findIndex((b) => b.id === selectedId);
    if (i < 0) return;
    blocks.splice(i, 1);
    selectedId = blocks[i]?.id || blocks[i - 1]?.id || null;
    renderBlocks();
    syncInspector();
    scheduleAutoSave();
  });

  /* Synchronisation avec page-settings.js */
  document.addEventListener("page:config", (e) => {
    const cfg = e.detail;
    if (!cfg || cfg.page_key !== "projet3") return;
    if (Array.isArray(cfg.blocks)) {
      blocks = cfg.blocks;
      if (!blocks.some((b) => b.id === selectedId)) {
        selectedId = blocks[0]?.id || null;
      }
    }
    renderBlocks();
    syncInspector();
  });

  document.addEventListener("auth:change", () => {
    renderBlocks();
    syncInspector();
  });

  if (window.PORTFOLIO_PAGE_CONFIG?.page_key === "projet3") {
    blocks = Array.isArray(window.PORTFOLIO_PAGE_CONFIG.blocks) ? window.PORTFOLIO_PAGE_CONFIG.blocks : [];
  }
  renderBlocks();
  syncInspector();
})();
