(() => {
  "use strict";

  const officialList = document.querySelector("#official-list");
  const officialCount = document.querySelector("#official-count");
  const lightbox = document.querySelector("#lightbox");

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const formatDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? String(iso || "")
      : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(d);
  };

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

  const renderOfficial = async () => {
    try {
      const res = await fetch("data/publications.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = await res.json();
      if (!Array.isArray(items)) throw new Error("Format JSON invalide.");

      if (officialCount) {
        officialCount.textContent = `${items.length} publication${items.length > 1 ? "s" : ""}`;
      }
      officialList.replaceChildren();

      if (!items.length) {
        officialList.append(el("p", "posts-empty", "Aucune publication pour le moment."));
        return;
      }

      items.forEach((item) => {
        const card = el("article", "post-card");
        const head = el("header", "post-heading");
        const badge = el("span", "etiquette", item.categorie || "Publication");
        const date = el("time", "post-date", formatDate(item.date));
        head.append(badge, date);
        card.append(head, el("h3", "post-title", item.titre || "Sans titre"), el("p", "post-description", item.description || ""));

        if (Array.isArray(item.images) && item.images.length) {
          const gal = el("div", "post-images");
          item.images.forEach((imgData) => {
            const btn = el("button", "post-image-btn");
            btn.type = "button";
            btn.setAttribute("aria-label", `Agrandir ${imgData.alt || "l'image"}`);
            const img = el("img", "post-image");
            img.src = imgData.src;
            img.alt = imgData.alt || "";
            img.loading = "lazy";
            btn.append(img);
            btn.addEventListener("click", () => openPreview(imgData.src, imgData.alt));
            gal.append(btn);
          });
          card.append(gal);
        }

        const links = [...(item.fichiers || []), ...(item.liens || [])];
        if (links.length) {
          const att = el("div", "post-attachments");
          links.forEach((l) => {
            const a = el("a", "post-attachment", `↗ ${l.label || l.url}`);
            a.href = l.url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            att.append(a);
          });
          card.append(att);
        }
        officialList.append(card);
      });
    } catch (err) {
      officialList.replaceChildren(el("p", "posts-empty", `Impossible de charger data/publications.json (${err.message}).`));
    }
  };

  renderOfficial();
})();
