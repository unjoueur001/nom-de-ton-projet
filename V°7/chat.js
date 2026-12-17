(() => {
  "use strict";
  const cv = document.querySelector("#chat");
  const wrap = document.querySelector("#chat-wrap");
  if (!cv || !wrap) return;
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ===== Le chat : dessiné pixel par pixel sur un canvas de 24x24 ===== */
  const g = cv.getContext("2d");
  const COUL = { D: "#b8530f", M: "#ec7d1c", O: "#f7a440", W: "#ffe2b8", P: "#e8837c" };
  const OEIL = "#3b1d0a";
  const CHAT = [
    "...DD......DD.......",
    "...DMD....DMD.......",
    "...DMMDDDDMMD.......",
    "..DOOOMOOMOOOD......",
    "..DOOOOOOOOOOD......",
    "..DOWOOOOOOWOD......",
    "..DOOWWPPWWOOD......",
    "..DOOWWWWWWOOD......",
    "...DOOOOOOOOD.......",
    "...DOOWWWWOOD.......",
    "...DOOWWWWOOD.......",
    "...DOOOWWOOOD.......",
    "...DMOOOOOOMD.......",
    "..DMOOOOOOOOMD......",
    "..DMOOOMMOOOMD......",
    "..DMOOOMMOOOMD......",
    "..DMOOOMMOOOMD......",
    "..DMOOOMMOOOMD......",
    "..DMWWOMMOWWMD......",
    "...DDDDDDDDDD......."
  ];
  const DY = 4; /* lignes du haut réservées au cœur */
  const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const rang = (r, y) => {
    for (let x = 0; x < 20; x++) { const c = COUL[CHAT[r][x]]; if (c) R(c, x, y); }
  };
  let f = 0, ph = 0, vite = 1, joie = false, timer = null, saut = false, tCoeur = 0, tBulle = 0, derniere = -1, touche = false;

  const dessiner = () => {
    g.clearRect(0, 0, 24, 24);
    const sw = Math.sin(ph);
    [[14, 18], [15, 18], [16, 17], [17, 16], [17, 15], [17, 14]].forEach(([x, y]) => R(COUL.M, x, y + DY, 2));
    for (let k = 1; k <= 4; k++) R(k === 4 ? COUL.D : COUL.M, 17 + Math.round(sw * k * 0.75), 14 - k + DY, 2);
    for (let r = 9; r < 20; r++) rang(r, r + DY);
    const br = Math.floor(f / 6) % 2; /* respiration */
    for (let r = 0; r < 9; r++) rang(r, r + DY + br);
    const y = 4 + DY + br;
    if (f % 21 === 20) { R(OEIL, 4, y + 1, 2); R(OEIL, 10, y + 1, 2); } /* clignement */
    else { R(OEIL, 4, y, 2, 2); R(OEIL, 10, y, 2, 2); R("#fff", 4, y); R("#fff", 10, y); }
    if (joie && f % 4 < 3) {
      const c = "#ff6b9d";
      R(c, 6, 0); R(c, 8, 0); R(c, 5, 1, 5); R(c, 6, 2, 3); R(c, 7, 3);
    }
    if (document.documentElement.dataset.saison === "hiver") {
      R("#e63946", 4, 12 + br, 8, 2);
      R("#ffd166", 9, 13 + br, 2, 2);
    }
  };
  const tick = () => { f++; ph += 0.35 * vite; dessiner(); };
  const lancer = () => { if (!timer) timer = setInterval(tick, 140); };
  const arreter = () => { clearInterval(timer); timer = null; };

  /* ===== Bulle de dialogue ===== */
  const bulle = document.createElement("div");
  bulle.className = "bulle-chat";
  bulle.setAttribute("role", "status");
  wrap.append(bulle);
  const dire = (texte, coeur = false) => {
    if (!texte) return;
    bulle.textContent = texte;
    bulle.classList.remove("on");
    void bulle.offsetWidth;
    bulle.classList.add("on");
    clearTimeout(tBulle);
    tBulle = setTimeout(() => bulle.classList.remove("on"), 3200);
    if (coeur) aimer();
  };

  /* ===== Caresses : cœur, ronronnement, queue rapide ===== */
  const aimer = () => {
    joie = true; vite = 2.5;
    wrap.classList.add("ronron");
    clearTimeout(tCoeur);
    tCoeur = setTimeout(() => { joie = false; vite = 1; wrap.classList.remove("ronron"); dessiner(); }, 2200);
    dessiner();
  };
  const CARESSES = [
    "Bienvenue sur le portfolio !",
    "Ravi de vous accompagner.",
    "Belle sélection de projets.",
    "N'hésitez pas à explorer !",
    "Merci pour votre visite."
  ];
  const etincelles = () => {
    if (calme) return;
    const couleurs = ["#6ee7b7", "#a7f3d0", "#ffd166", "#ff8fab"];
    for (let k = 0; k < 5; k++) {
      const p = document.createElement("span");
      p.className = "chat-spark";
      p.style.setProperty("--sx", `${(k - 2) * 18 + (Math.random() * 10 - 5)}px`);
      p.style.setProperty("--sy", `${-28 - Math.random() * 24}px`);
      p.style.background = couleurs[k % couleurs.length];
      p.addEventListener("animationend", () => p.remove());
      wrap.append(p);
    }
  };
  const caresser = () => {
    touche = true;
    let i;
    do { i = Math.floor(Math.random() * CARESSES.length); } while (i === derniere);
    derniere = i;
    etincelles();
    dire(CARESSES[i], true);
  };
  cv.addEventListener("click", (e) => { e.stopPropagation(); caresser(); });
  cv.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); caresser(); }
  });
  wrap.addEventListener("pointerenter", () => { if (!joie) vite = 2; });
  wrap.addEventListener("pointerleave", () => { if (!joie) vite = 1; });

  /* ===== Le chat saute d'un endroit à l'autre du site ===== */
  const aller = (cible, texte, coeur = false) => {
    if (!cible) return;
    touche = true;
    if (cible === wrap.parentElement) { dire(texte, coeur); return; }
    if (saut) return;
    const a = wrap.getBoundingClientRect();
    cible.append(wrap);
    const b = wrap.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (calme || !wrap.animate) { dire(texte, coeur); return; }
    saut = true;
    const anim = wrap.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(1, 1)` },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 85}px) scale(0.94, 1.08)`, offset: 0.48 },
      { transform: "translate(0, 0) scale(1.12, 0.88)", offset: 0.86 },
      { transform: "translate(0, 0) scale(1, 1)" }
    ], { duration: Math.min(1300, 500 + Math.hypot(dx, dy) * 0.22), easing: "cubic-bezier(.22, 1, .36, 1)" });
    anim.onfinish = anim.oncancel = () => { saut = false; dire(texte, coeur); };
  };

  /* Un clic sur une carte : le chat y saute et commente */
  document.querySelectorAll(".projet-card").forEach((c) => {
    c.addEventListener("click", (e) => {
      if (e.target.closest("a, .chat-wrap")) return;
      aller(c, c.dataset.chat);
    });
  });

  /* Le reste du site peut parler au chat */
  document.addEventListener("chat:aller", (e) => aller(e.detail.cible, e.detail.texte, e.detail.coeur));
  document.addEventListener("chat:dire", (e) => dire(e.detail.texte, e.detail.coeur));

  dessiner();
  if (!calme && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => (e.isIntersecting ? lancer() : arreter())).observe(cv);
    setTimeout(() => { if (!touche) dire("Cliquez sur une carte pour explorer."); }, 6000);
  }
})();
