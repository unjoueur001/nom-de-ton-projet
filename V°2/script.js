(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Apparition au défilement (décalage selon la position dans le groupe) */
  const items = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entrees) => {
      entrees.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("visible");
        io.unobserve(e.target);
      });
    }, { threshold: 0.15 });
    items.forEach((el) => {
      el.style.setProperty("--i", [...el.parentElement.children].indexOf(el) % 6);
      io.observe(el);
    });
  } else {
    items.forEach((el) => el.classList.add("visible"));
  }

  /* Barre de progression + bouton retour en haut */
  const barre = document.createElement("div");
  barre.className = "progress";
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
    haut.classList.toggle("visible", h.scrollTop > 400);
    attente = false;
  };
  addEventListener("scroll", () => {
    if (!attente) { attente = true; requestAnimationFrame(maj); }
  }, { passive: true });
  maj();
  haut.addEventListener("click", () => scrollTo({ top: 0, behavior: calme ? "auto" : "smooth" }));

  /* Compteurs animés (accueil) */
  $$("[data-compte]").forEach((el) => {
    const cible = Number(el.dataset.compte);
    if (calme || !("IntersectionObserver" in window)) { el.textContent = cible; return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const debut = performance.now();
      const pas = (t) => {
        const p = Math.min((t - debut) / 1200, 1);
        el.textContent = Math.round(cible * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
    io.observe(el);
  });

  /* Visionneuse de la galerie */
  const dlg = $("#lightbox");
  if (dlg && typeof dlg.showModal === "function") {
    const img = $("img", dlg);
    const legende = $("p", dlg);
    const photos = $$(".zoom");
    let i = 0;
    const afficher = (n) => {
      i = (n + photos.length) % photos.length;
      const p = $("img", photos[i]);
      img.style.animation = "none";
      void img.offsetWidth; /* relance l'animation de fondu */
      img.style.animation = "";
      img.src = p.src;
      img.alt = p.alt;
      legende.textContent = $("figcaption", photos[i].closest("figure")).textContent.trim();
    };
    photos.forEach((b, n) => b.addEventListener("click", () => { afficher(n); dlg.showModal(); }));
    $(".prev", dlg).addEventListener("click", () => afficher(i - 1));
    $(".next", dlg).addEventListener("click", () => afficher(i + 1));
    $(".fermer", dlg).addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") afficher(i - 1);
      if (e.key === "ArrowRight") afficher(i + 1);
    });
  }
})();
