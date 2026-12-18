(() => {
  "use strict";

  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";

  const officialList = document.querySelector("#official-list");
  const officialCount = document.querySelector("#official-count");
  const lightbox = document.querySelector("#lightbox");
  const studio = document.querySelector("#admin-studio");
  const postForm = document.querySelector("#post-form");
  const queueList = document.querySelector("#studio-queue");
  const statusEl = document.querySelector("#studio-status");
  const submitBtn = document.querySelector("#studio-submit");
  const fontSelect = document.querySelector("#post-font");
  const styleSelect = document.querySelector("#post-style");
  const colorInput = document.querySelector("#post-color");
  const previewCard = document.querySelector("#studio-preview");
  const previewTitle = document.querySelector("#preview-title");
  const previewCategory = document.querySelector("#preview-category");
  const previewDesc = document.querySelector("#preview-desc");

  const HEX_RE = /^#[0-9a-fA-F]{6}$/;
  const isDarkHex = (hex) => {
    if (!HEX_RE.test(hex || "")) return false;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 138;
  };

  const applyPostAppearance = (card, font, cardStyle, cardColor) => {
    const safeFont = font || "default";
    const safeStyle = cardStyle || "classic";
    const safeColor = HEX_RE.test(cardColor || "") ? cardColor : "";
    card.dataset.font = safeFont;
    card.dataset.cardStyle = safeStyle;

    const usesCustomColor = Boolean(safeColor) && (safeStyle === "custom" || safeStyle === "classic" || safeStyle === "pixel16");
    if (usesCustomColor && safeColor.toLowerCase() !== "#ffffff") {
      card.style.setProperty("--post-bg", safeColor);
      card.dataset.hasCustomBg = "true";
      card.dataset.cardDark = isDarkHex(safeColor) ? "true" : "false";
    } else {
      card.style.removeProperty("--post-bg");
      delete card.dataset.hasCustomBg;
      delete card.dataset.cardDark;
    }
  };

  const updateStudioPreview = () => {
    if (!previewCard) return;
    const t = document.querySelector("#post-title")?.value.trim();
    const c = document.querySelector("#post-category")?.value || "Publication";
    const d = document.querySelector("#post-description")?.value.trim();
    if (previewTitle) previewTitle.textContent = t || "Titre de ton post";
    if (previewCategory) previewCategory.textContent = c;
    if (previewDesc) previewDesc.textContent = d || "Ton texte apparaîtra avec cette police et ce style de fond.";
    applyPostAppearance(
      previewCard,
      fontSelect?.value || "default",
      styleSelect?.value || "classic",
      colorInput?.value || ""
    );
  };

  ["#post-title", "#post-category", "#post-description", "#post-font", "#post-style", "#post-color"].forEach((sel) => {
    const node = document.querySelector(sel);
    node?.addEventListener("input", updateStudioPreview);
    node?.addEventListener("change", updateStudioPreview);
  });

  document.querySelectorAll(".studio-swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hex = btn.dataset.color || "#ffffff";
      if (colorInput) colorInput.value = hex;
      if (styleSelect && !["classic", "pixel16", "custom"].includes(styleSelect.value)) {
        styleSelect.value = "custom";
      }
      updateStudioPreview();
    });
  });

  updateStudioPreview();

  let pendingAttachments = [];

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const formatDate = (val) => {
    const d = typeof val === "number" ? new Date(val * 1000) : new Date(val);
    return Number.isNaN(d.getTime())
      ? String(val || "")
      : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(d);
  };

  const formatSize = (bytes) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  };

  const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}`));
    reader.readAsDataURL(file);
  });

  const openPreview = (src, alt) => {
    if (!lightbox || typeof lightbox.showModal !== "function") return;
    const img = lightbox.querySelector("img");
    const cap = lightbox.querySelector("p");
    if (img) { img.src = src; img.alt = alt || ""; }
    if (cap) cap.textContent = alt || "";
    lightbox.showModal();
  };

  if (lightbox) {
    lightbox.querySelector(".fermer")?.addEventListener("click", () => lightbox.close());
    lightbox.addEventListener("click", (e) => { if (e.target === lightbox) lightbox.close(); });
  }

  /* ===== Mise à jour de l'accès au studio créateur Unjoueur001 ===== */
  const syncStudioVisibility = (user) => {
    const admin = isAdmin(user);
    if (studio) studio.hidden = !admin;
    document.querySelectorAll(".post-delete").forEach((b) => { b.hidden = !admin; });
  };

  document.addEventListener("auth:change", (e) => {
    syncStudioVisibility(e.detail?.user || null);
  });

  /* ===== Gestion de la file de fichiers / dossiers / vidéos / images / liens ===== */
  const renderQueue = () => {
    if (!queueList) return;
    queueList.replaceChildren();
    pendingAttachments.forEach((att, idx) => {
      const li = el("li", "studio-queue-item");
      const icon = att.kind === "image" ? "🖼️" : att.kind === "video" ? "🎬" : att.folder ? "📁" : att.kind === "link" ? "🔗" : "📎";
      const label = att.folder ? `${att.folder} / ${att.name}` : att.name;
      const meta = att.size ? ` (${formatSize(att.size)})` : "";
      li.append(el("span", "studio-queue-name", `${icon} ${label}${meta}`));
      const rm = el("button", "studio-queue-rm", "✕");
      rm.type = "button";
      rm.setAttribute("aria-label", `Retirer ${att.name}`);
      rm.addEventListener("click", () => {
        pendingAttachments.splice(idx, 1);
        renderQueue();
      });
      li.append(rm);
      queueList.append(li);
    });
  };

  const addFiles = async (files, fromFolder = false) => {
    if (!files || !files.length) return;
    if (statusEl) { statusEl.textContent = "Préparation des fichiers…"; statusEl.dataset.error = "false"; }

    for (const file of files) {
      try {
        const data = await readFileAsDataUrl(file);
        let kind = "file";
        if (file.type.startsWith("image/")) kind = "image";
        else if (file.type.startsWith("video/")) kind = "video";
        else if (fromFolder) kind = "folder";

        let folder = "";
        if (fromFolder && file.webkitRelativePath) {
          const parts = file.webkitRelativePath.split("/");
          if (parts.length > 1) folder = parts.slice(0, -1).join("/");
        }
        pendingAttachments.push({
          kind,
          name: file.name,
          mime: file.type || "application/octet-stream",
          size: file.size,
          folder,
          data,
          url: ""
        });
      } catch (err) {
        if (statusEl) { statusEl.textContent = err.message; statusEl.dataset.error = "true"; }
      }
    }
    if (statusEl && statusEl.dataset.error !== "true") statusEl.textContent = "";
    renderQueue();
  };

  document.querySelector("#pick-media")?.addEventListener("change", (e) => {
    addFiles([...e.target.files], false);
    e.target.value = "";
  });
  document.querySelector("#pick-files")?.addEventListener("change", (e) => {
    addFiles([...e.target.files], false);
    e.target.value = "";
  });
  document.querySelector("#pick-folder")?.addEventListener("change", (e) => {
    addFiles([...e.target.files], true);
    e.target.value = "";
  });

  document.querySelector("#add-link-btn")?.addEventListener("click", () => {
    const labelIn = document.querySelector("#post-link-label");
    const urlIn = document.querySelector("#post-link-url");
    const url = (urlIn?.value || "").trim();
    if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
      if (statusEl) { statusEl.textContent = "Entre un lien valide commençant par https://"; statusEl.dataset.error = "true"; }
      return;
    }
    pendingAttachments.push({
      kind: "link",
      name: (labelIn?.value || "").trim() || url,
      mime: "",
      size: 0,
      folder: "",
      data: "",
      url
    });
    if (labelIn) labelIn.value = "";
    if (urlIn) urlIn.value = "";
    if (statusEl) { statusEl.textContent = ""; statusEl.dataset.error = "false"; }
    renderQueue();
  });

  /* ===== Publication d'un nouveau post (Unjoueur001 uniquement) ===== */
  postForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.querySelector("#post-title")?.value.trim() || "";
    const category = document.querySelector("#post-category")?.value || "Publication";
    const description = document.querySelector("#post-description")?.value.trim() || "";
    const font = fontSelect?.value || "default";
    const card_style = styleSelect?.value || "classic";
    const rawColor = colorInput?.value || "";
    const card_color = rawColor.toLowerCase() === "#ffffff" && card_style !== "custom" ? "" : rawColor;
    if (!title) {
      if (statusEl) { statusEl.textContent = "Ajoute un titre à ta publication."; statusEl.dataset.error = "true"; }
      return;
    }
    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) { statusEl.textContent = "Publication en cours…"; statusEl.dataset.error = "false"; }

    try {
      const res = await fetch(`${API_BASE}/api/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title, category, description, font, card_style, card_color, attachments: pendingAttachments })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);

      postForm.reset();
      if (colorInput) colorInput.value = "#ffffff";
      updateStudioPreview();
      pendingAttachments = [];
      renderQueue();
      if (statusEl) { statusEl.textContent = "Post publié !"; statusEl.dataset.error = "false"; }
      await renderAllPosts();
    } catch (err) {
      if (statusEl) { statusEl.textContent = err.message; statusEl.dataset.error = "true"; }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  /* ===== Rendu d'une carte de publication (images, vidéos, dossiers, fichiers, liens) ===== */
  const buildPostCard = (post, fromApi) => {
    const card = el("article", "post-card");
    applyPostAppearance(card, post.font, post.card_style, post.card_color);
    const head = el("header", "post-heading");
    const leftHead = el("div", "post-heading-left");
    leftHead.append(
      el("span", "etiquette", post.category || "Publication"),
      el("time", "post-date", `${post.author || "Unjoueur001"} · ${formatDate(post.created_at || post.date)}`)
    );
    head.append(leftHead);

    if (fromApi) {
      const del = el("button", "post-delete", "Supprimer");
      del.type = "button";
      del.hidden = !isAdmin(getCurrentUser());
      del.addEventListener("click", async () => {
        if (!confirm(`Supprimer le post « ${post.title} » ?`)) return;
        try {
          const res = await fetch(`${API_BASE}/api/posts/${post.id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${getToken()}` }
          });
          if (!res.ok) throw new Error("Suppression refusée.");
          await renderAllPosts();
        } catch (err) {
          alert(err.message);
        }
      });
      head.append(del);
    }

    card.append(
      head,
      el("h3", "post-title", post.title || "Sans titre")
    );
    if (post.description) {
      card.append(el("p", "post-description", post.description));
    }

    const atts = Array.isArray(post.attachments) ? post.attachments : [];
    const images = atts.filter((a) => a.kind === "image" && (a.data || a.url));
    const videos = atts.filter((a) => a.kind === "video" && (a.data || a.url));
    const files = atts.filter((a) => a.kind !== "image" && a.kind !== "video");

    if (images.length) {
      const gal = el("div", "post-images");
      images.forEach((imgData) => {
        const src = imgData.data || imgData.url;
        const btn = el("button", "post-image-btn");
        btn.type = "button";
        btn.setAttribute("aria-label", `Agrandir ${imgData.name || "l'image"}`);
        const img = el("img", "post-image");
        img.src = src;
        img.alt = imgData.name || post.title;
        img.loading = "lazy";
        btn.append(img);
        btn.addEventListener("click", () => openPreview(src, imgData.name || post.title));
        gal.append(btn);
      });
      card.append(gal);
    }

    if (videos.length) {
      const vids = el("div", "post-videos");
      videos.forEach((v) => {
        const wrap = el("div", "post-video-wrap");
        const video = document.createElement("video");
        video.className = "post-video";
        video.controls = true;
        video.preload = "metadata";
        video.src = v.data || v.url;
        wrap.append(video);
        if (v.name) wrap.append(el("span", "post-video-name", `🎬 ${v.name}`));
        vids.append(wrap);
      });
      card.append(vids);
    }

    if (files.length) {
      const folders = new Map();
      const loose = [];
      files.forEach((f) => {
        if (f.folder) {
          if (!folders.has(f.folder)) folders.set(f.folder, []);
          folders.get(f.folder).push(f);
        } else {
          loose.push(f);
        }
      });

      const attBox = el("div", "post-attachments");
      folders.forEach((items, folderName) => {
        const det = document.createElement("details");
        det.className = "post-folder";
        det.open = true;
        const sum = el("summary", "post-folder-title", `📁 ${folderName} (${items.length} fichier${items.length > 1 ? "s" : ""})`);
        det.append(sum);
        const list = el("div", "post-folder-files");
        items.forEach((f) => {
          const a = el("a", "post-attachment", `📄 ${f.name}${f.size ? ` · ${formatSize(f.size)}` : ""}`);
          a.href = f.data || f.url;
          a.download = f.name;
          list.append(a);
        });
        det.append(list);
        attBox.append(det);
      });

      loose.forEach((f) => {
        const isLink = f.kind === "link";
        const a = el("a", "post-attachment", `${isLink ? "↗" : "📎"} ${f.name}${f.size ? ` · ${formatSize(f.size)}` : ""}`);
        a.href = isLink ? f.url : (f.data || f.url);
        if (isLink) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
        else { a.download = f.name; }
        attBox.append(a);
      });
      card.append(attBox);
    }

    return card;
  };

  /* ===== Chargement des posts uniquement depuis l'API Render (avec indicateur de chargement) ===== */
  const renderAllPosts = async () => {
    if (!officialList) return;
    let apiPosts = [];
    let failed = false;

    const loader = el("div", "api-loader");
    const spin = el("span", "api-spinner");
    spin.setAttribute("aria-hidden", "true");
    const loaderMsg = el("span", "api-loader-text", "Chargement des publications…");
    loader.append(spin, loaderMsg);
    officialList.replaceChildren(loader);
    if (officialCount) officialCount.textContent = "Chargement…";

    const slowTimer = setTimeout(() => {
      loaderMsg.textContent = "Réveil du serveur en cours, merci de patienter quelques secondes…";
    }, 3000);

    try {
      const res = await fetch(`${API_BASE}/api/posts`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.posts)) apiPosts = data.posts;
      } else {
        failed = true;
      }
    } catch {
      failed = true;
    } finally {
      clearTimeout(slowTimer);
    }

    if (failed) {
      if (officialCount) officialCount.textContent = "Serveur indisponible";
      officialList.replaceChildren();
      const box = el("div", "api-error-box");
      box.append(el("p", "posts-empty", "Impossible de joindre le serveur pour le moment."));
      const retry = el("button", "btn btn-primary", "Réessayer");
      retry.type = "button";
      retry.addEventListener("click", renderAllPosts);
      box.append(retry);
      officialList.append(box);
      return;
    }

    const total = apiPosts.length;
    if (officialCount) {
      officialCount.textContent = `${total} publication${total > 1 ? "s" : ""}`;
    }
    officialList.replaceChildren();

    if (!total) {
      officialList.append(el("p", "posts-empty", "Aucune publication pour le moment."));
      return;
    }

    apiPosts.forEach((p) => officialList.append(buildPostCard(p, true)));
  };

  syncStudioVisibility(getCurrentUser());
  renderAllPosts();
})();
