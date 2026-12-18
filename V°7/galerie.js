(() => {
  "use strict";

  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";

  const galleryGrid = document.querySelector(".galerie-details");
  const studio = document.querySelector("#gallery-studio");
  const form = document.querySelector("#gallery-form");
  const fileInput = document.querySelector("#gallery-file");
  const titleInput = document.querySelector("#gallery-title");
  const shaderInput = document.querySelector("#gallery-shader");
  const previewWrap = document.querySelector("#gallery-preview-wrap");
  const previewImg = document.querySelector("#gallery-preview-img");
  const statusEl = document.querySelector("#gallery-status");
  const submitBtn = document.querySelector("#gallery-submit");
  const countTag = document.querySelector("#gallery-count-tag");
  const lightbox = document.querySelector("#lightbox");

  if (!galleryGrid) return;

  const BASE_STATIC_COUNT = galleryGrid.querySelectorAll(".item-galerie").length;
  let preparedDataUrl = "";

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  const syncAdminVisibility = (user) => {
    const admin = isAdmin(user);
    if (studio) studio.hidden = !admin;
    document.querySelectorAll(".gallery-del-btn").forEach((b) => { b.hidden = !admin; });
  };

  document.addEventListener("auth:change", (e) => {
    syncAdminVisibility(e.detail?.user || null);
  });

  /* Compression / redimensionnement automatique pour un envoi rapide et léger */
  const compressImageFile = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire cette image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format d'image non reconnu."));
      img.onload = () => {
        const MAX_W = 1400;
        const scale = img.width > MAX_W ? MAX_W / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        let out = cv.toDataURL("image/webp", 0.84);
        if (!out.startsWith("data:image/webp")) {
          out = cv.toDataURL("image/jpeg", 0.86);
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  fileInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (statusEl) { statusEl.textContent = "Optimisation de l'image…"; statusEl.dataset.error = "false"; }
    try {
      preparedDataUrl = await compressImageFile(file);
      if (previewImg) previewImg.src = preparedDataUrl;
      if (previewWrap) previewWrap.hidden = false;
      if (titleInput && !titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      }
      if (statusEl) statusEl.textContent = "";
    } catch (err) {
      preparedDataUrl = "";
      if (previewWrap) previewWrap.hidden = true;
      if (statusEl) { statusEl.textContent = err.message; statusEl.dataset.error = "true"; }
    }
  });

  const openLightbox = (src, caption) => {
    if (!lightbox || typeof lightbox.showModal !== "function") return;
    const img = lightbox.querySelector("img");
    const cap = lightbox.querySelector("p");
    if (img) { img.src = src; img.alt = caption || ""; }
    if (cap) cap.textContent = caption || "";
    lightbox.showModal();
  };

  const buildPhotoFigure = (photo) => {
    const fig = document.createElement("figure");
    fig.className = "item-galerie reveal visible dynamic-photo";
    fig.dataset.photoId = String(photo.id);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zoom";
    btn.setAttribute("aria-label", `Agrandir : ${photo.title}`);

    const img = document.createElement("img");
    img.src = photo.image_data;
    img.alt = photo.title;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = 400;
    img.height = 225;
    btn.append(img);

    const fullCap = photo.shader ? `${photo.title} — ${photo.shader}` : photo.title;
    btn.addEventListener("click", () => openLightbox(photo.image_data, fullCap));

    const cap = document.createElement("figcaption");
    cap.textContent = photo.title;
    if (photo.shader) {
      const tag = document.createElement("span");
      tag.className = "gallery-shader-tag";
      tag.textContent = photo.shader;
      cap.append(" ", tag);
    }

    const del = document.createElement("button");
    del.type = "button";
    del.className = "gallery-del-btn";
    del.textContent = "🗑️ Supprimer";
    del.hidden = !isAdmin(getCurrentUser());
    del.addEventListener("click", async () => {
      if (!confirm(`Supprimer la photo « ${photo.title} » ?`)) return;
      try {
        const res = await fetch(`${API_BASE}/api/gallery/${photo.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${getToken()}` }
        });
        if (!res.ok) throw new Error("Suppression refusée.");
        await loadGallery();
      } catch (err) {
        alert(err.message);
      }
    });

    fig.append(btn, cap, del);
    return fig;
  };

  const loadGallery = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/gallery`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const photos = Array.isArray(data.photos) ? data.photos : [];

      galleryGrid.querySelectorAll(".dynamic-photo").forEach((el) => el.remove());
      const firstStatic = galleryGrid.firstElementChild;
      photos.forEach((p) => {
        const fig = buildPhotoFigure(p);
        galleryGrid.insertBefore(fig, firstStatic);
      });

      const total = BASE_STATIC_COUNT + photos.length;
      if (countTag) {
        countTag.textContent = `Photographie in-game · ${total} clichés`;
      }
    } catch {}
  };

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = titleInput?.value.trim() || "";
    const shader = shaderInput?.value.trim() || "";
    if (!preparedDataUrl) {
      if (statusEl) { statusEl.textContent = "Choisis d'abord une photographie."; statusEl.dataset.error = "true"; }
      return;
    }
    if (!title) {
      if (statusEl) { statusEl.textContent = "Ajoute une légende pour la photo."; statusEl.dataset.error = "true"; }
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) { statusEl.textContent = "Envoi en cours…"; statusEl.dataset.error = "false"; }

    try {
      const res = await fetch(`${API_BASE}/api/gallery`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title, shader, image_data: preparedDataUrl })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);

      form.reset();
      preparedDataUrl = "";
      if (previewWrap) previewWrap.hidden = true;
      if (statusEl) { statusEl.textContent = "Photo ajoutée à la galerie !"; statusEl.dataset.error = "false"; }
      await loadGallery();
    } catch (err) {
      if (statusEl) { statusEl.textContent = err.message; statusEl.dataset.error = "true"; }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  syncAdminVisibility(getCurrentUser());
  loadGallery();
})();
