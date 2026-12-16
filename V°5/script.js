(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Apparition au défilement */
  const items = $$(".reveal");
  if ("IntersectionObserver" in window && !calme) {
    const io = new IntersectionObserver((entrees) => {
      entrees.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("visible");
        io.unobserve(e.target);
      });
    }, { threshold: 0.12 });
    items.forEach((el) => {
      el.style.setProperty("--i", String([...el.parentElement.children].indexOf(el) % 6));
      io.observe(el);
    });
  } else {
    items.forEach((el) => el.classList.add("visible"));
  }

  /* Barre de progression + bouton retour en haut */
  const barre = document.createElement("div");
  barre.className = "progress";
  barre.setAttribute("aria-hidden", "true");
  const haut = document.createElement("button");
  haut.className = "haut";
  haut.type = "button";
  haut.textContent = "↑";
  haut.setAttribute("aria-label", "Retour en haut de la page");
  document.body.append(barre, haut);

  let attente = false;
  const maj = () => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    barre.style.transform = `scaleX(${max > 0 ? h.scrollTop / max : 0})`;
    haut.classList.toggle("visible", h.scrollTop > 360);
    attente = false;
  };
  addEventListener("scroll", () => {
    if (!attente) {
      attente = true;
      requestAnimationFrame(maj);
    }
  }, { passive: true });
  maj();
  haut.addEventListener("click", () => scrollTo({ top: 0, behavior: calme ? "auto" : "smooth" }));

  /* Compteurs animés (accueil) */
  $$("[data-compte]").forEach((el) => {
    const cible = Number(el.dataset.compte);
    if (calme || !("IntersectionObserver" in window)) {
      el.textContent = String(cible);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const debut = performance.now();
      const pas = (t) => {
        const p = Math.min((t - debut) / 1000, 1);
        el.textContent = String(Math.round(cible * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    }, { threshold: 0.2 });
    io.observe(el);
  });

  /* Visionneuse de la galerie */
  const dlg = $("#lightbox");
  const photos = $$(".zoom");
  if (dlg && typeof dlg.showModal === "function" && photos.length) {
    const img = $("img", dlg);
    const legende = $("p", dlg);
    const prevBtn = $(".prev", dlg);
    const nextBtn = $(".next", dlg);
    const closeBtn = $(".fermer", dlg);
    let i = 0;

    const afficher = (n) => {
      i = (n + photos.length) % photos.length;
      const p = $("img", photos[i]);
      if (!p || !img) return;
      img.src = p.src;
      img.alt = p.alt;
      const captionEl = photos[i].closest("figure")?.querySelector("figcaption");
      if (legende) legende.textContent = captionEl ? captionEl.textContent.trim() : "";
    };

    photos.forEach((b, n) => b.addEventListener("click", () => {
      afficher(n);
      dlg.showModal();
    }));
    prevBtn?.addEventListener("click", () => afficher(i - 1));
    nextBtn?.addEventListener("click", () => afficher(i + 1));
    closeBtn?.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") afficher(i - 1);
      if (e.key === "ArrowRight") afficher(i + 1);
    });
  }

  /* Inclinaison 3D subtile des cartes selon la souris */
  if (matchMedia("(hover: hover)").matches && !calme) {
    $$(".projet-card, .item-galerie").forEach((c) => {
      c.addEventListener("pointermove", (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        c.style.setProperty("--ry", `${(x * 5).toFixed(2)}deg`);
        c.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
      });
      c.addEventListener("pointerleave", () => {
        c.style.removeProperty("--rx");
        c.style.removeProperty("--ry");
      });
    });
  }
})();
