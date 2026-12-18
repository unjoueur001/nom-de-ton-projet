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
  const rang = (r, y, dx = 0) => {
    for (let x = 0; x < 20; x++) {
      const c = COUL[CHAT[r][x]];
      if (c) R(c, x + dx, y);
    }
  };

  let f = 0, ph = 0, vite = 1, joie = false, timer = null, saut = false, tCoeur = 0, tBulle = 0, derniere = -1, touche = false;
  let etat = "repos"; /* "repos" | "saut" | "grimpe" | "descend" */
  let visible = true;

  const dessinerEcharpe = (dy, dx = 0) => {
    if (document.documentElement.dataset.saison === "hiver") {
      R("#e63946", 4 + dx, 12 + dy, 8, 2);
      R("#ffd166", 9 + dx, 13 + dy, 2, 2);
    }
  };

  const dessiner = () => {
    g.clearRect(0, 0, 24, 24);
    const sw = Math.sin(ph);

    if (etat === "grimpe" || etat === "descend") {
      const pas = f % 2;
      const dx = etat === "grimpe" ? (pas ? 1 : 0) : (pas ? 0 : 1);
      const patteG = pas ? -1 : 1;
      const patteD = pas ? 1 : -1;

      /* Queue tendue vers le bas pour garder l'équilibre */
      for (let k = 0; k < 5; k++) {
        R(k === 4 ? COUL.D : COUL.M, 9 + dx + Math.round(Math.sin(ph + k * 0.5)), 19 + k, 2, 1);
      }
      /* Corps collé au mur */
      for (let r = 9; r < 18; r++) rang(r, r + DY - 1, dx);
      /* Tête levée (grimpe) ou baissée (descend) */
      const teteY = etat === "grimpe" ? -1 : 1;
      for (let r = 0; r < 9; r++) rang(r, r + DY + teteY, dx);
      const yOeil = 4 + DY + teteY;
      R(OEIL, 4 + dx, yOeil, 2, 2); R(OEIL, 10 + dx, yOeil, 2, 2);
      R("#fff", 4 + dx, yOeil); R("#fff", 10 + dx, yOeil);
      dessinerEcharpe(teteY, dx);

      /* Pattes qui s'agrippent en alternance sur le mur */
      R(COUL.D, 1 + dx, 12 + patteG, 2, 3); R(COUL.W, 1 + dx, 12 + patteG, 2, 1);
      R(COUL.D, 13 + dx, 12 + patteD, 2, 3); R(COUL.W, 13 + dx, 12 + patteD, 2, 1);
      R(COUL.D, 2 + dx, 18 + patteD, 2, 3); R(COUL.W, 2 + dx, 20 + patteD, 2, 1);
      R(COUL.D, 12 + dx, 18 + patteG, 2, 3); R(COUL.W, 12 + dx, 20 + patteG, 2, 1);
      return;
    }

    if (etat === "saut") {
      /* Queue étirée en l'air */
      for (let k = 0; k < 5; k++) R(k === 4 ? COUL.D : COUL.M, 15 + k, 15 - Math.floor(k * 0.6) + DY, 2, 1);
      /* Corps légèrement relevé */
      for (let r = 9; r < 18; r++) rang(r, r + DY - 1);
      /* Tête alerte */
      for (let r = 0; r < 9; r++) rang(r, r + DY - 1);
      const y = 3 + DY;
      R(OEIL, 4, y, 2, 2); R(OEIL, 10, y, 2, 2); R("#fff", 4, y); R("#fff", 10, y);
      dessinerEcharpe(-1);
      /* Pattes écartées en plein saut */
      R(COUL.W, 2, 21, 2, 2); R(COUL.D, 2, 20, 2, 1);
      R(COUL.W, 12, 21, 2, 2); R(COUL.D, 12, 20, 2, 1);
      return;
    }

    /* Position repos */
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
    dessinerEcharpe(br);
  };

  const tick = () => {
    if (document.hidden) return;
    f++;
    ph += 0.35 * vite;
    dessiner();
  };
  const lancer = () => { if (!timer && !calme) timer = setInterval(tick, etat === "repos" ? 140 : 80); };
  const arreter = () => { clearInterval(timer); timer = null; };
  const majCadence = () => { if (timer) { arreter(); lancer(); } };

  /* ===== Bulle de dialogue ===== */
  const bulle = document.createElement("div");
  bulle.className = "bulle-chat";
  bulle.setAttribute("role", "status");
  bulle.setAttribute("aria-live", "polite");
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
  const etincelles = (couleurs = ["#6ee7b7", "#a7f3d0", "#ffd166", "#ff8fab"]) => {
    if (calme) return;
    for (let k = 0; k < 5; k++) {
      const p = document.createElement("span");
      p.className = "chat-spark";
      p.style.setProperty("--sx", `${(k - 2) * 18 + (Math.random() * 10 - 5)}px`);
      p.style.setProperty("--sy", `${-24 - Math.random() * 24}px`);
      p.style.background = couleurs[k % couleurs.length];
      p.addEventListener("animationend", () => p.remove());
      wrap.append(p);
    }
  };
  let dansMaison = false;
  let derangements = 0;
  let fache = false;
  try { fache = sessionStorage.getItem("chat-fache") === "1"; } catch {}

  const emettreMaisonEtat = () => {
    document.dispatchEvent(new CustomEvent("chat:maison-etat", { detail: { dedans: dansMaison, fache } }));
  };

  const declencherGriffure = () => {
    const ov = document.createElement("div");
    ov.className = "claw-overlay";
    ov.setAttribute("aria-hidden", "true");
    ov.innerHTML = `<span class="claw-line c1"></span><span class="claw-line c2"></span><span class="claw-line c3"></span>`;
    document.body.appendChild(ov);
    setTimeout(() => ov.remove(), 950);
  };

  const caresser = () => {
    touche = true;
    if (fache) {
      dire("Non, tu m'as dérangé ! Je boude >:(", false);
      return;
    }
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

  /* ===== Le chat grimpe, descend en rappel/glissade ou saute vers sa cible ===== */
  const aller = (cible, texte, coeur = false, onArrive = null) => {
    if (!cible) return;
    touche = true;
    if (fache && !onArrive) {
      dire("Non, je ne t'aide plus ! >:(", false);
      return;
    }
    if (dansMaison && !onArrive) {
      dansMaison = false;
      derangements = 0;
      cv.classList.remove("chat-dedans");
      emettreMaisonEtat();
    }
    if (cible === wrap.parentElement) {
      dire(texte, coeur);
      if (onArrive) onArrive();
      return;
    }
    if (saut) return;

    const a = wrap.getBoundingClientRect();
    cible.append(wrap);
    const b = wrap.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;

    if (calme || !wrap.animate) {
      dire(texte, coeur);
      if (onArrive) onArrive();
      return;
    }

    saut = true;
    const dist = Math.hypot(dx, dy);
    const estVertical = Math.abs(dy) > 95;
    let keyframes, duree;

    if (estVertical && dy > 0) {
      /* Monter : saut d'élan, grimpe le long du mur, puis saut final d'arrivée */
      etat = "grimpe";
      duree = Math.min(1650, 720 + Math.abs(dy) * 0.45);
      keyframes = [
        { transform: `translate(${dx}px, ${dy}px) scale(1.1, 0.88)` },
        { transform: `translate(${dx * 0.82}px, ${dy * 0.84 - 26}px) rotate(-6deg) scale(0.95, 1.08)`, offset: 0.16 },
        { transform: `translate(${dx * 0.58}px, ${dy * 0.62}px) rotate(4deg) scale(0.96, 1.04)`, offset: 0.36 },
        { transform: `translate(${dx * 0.34}px, ${dy * 0.38}px) rotate(-4deg) scale(0.96, 1.04)`, offset: 0.56 },
        { transform: `translate(${dx * 0.14}px, ${dy * 0.16}px) rotate(4deg) scale(0.96, 1.04)`, offset: 0.74 },
        { transform: `translate(${dx * 0.04}px, -42px) rotate(-4deg) scale(0.94, 1.1)`, offset: 0.86 },
        { transform: "translate(0, 0) scale(1.14, 0.84)", offset: 0.94 },
        { transform: "translate(0, 0) scale(1, 1)" }
      ];
    } else if (estVertical && dy < 0) {
      /* Descendre : petit saut du rebord, descente agrippée au mur, puis réception */
      etat = "descend";
      duree = Math.min(1550, 680 + Math.abs(dy) * 0.42);
      keyframes = [
        { transform: `translate(${dx}px, ${dy}px) scale(1.08, 0.9)` },
        { transform: `translate(${dx * 0.88}px, ${dy - 36}px) rotate(6deg) scale(0.94, 1.08)`, offset: 0.14 },
        { transform: `translate(${dx * 0.65}px, ${dy * 0.72}px) rotate(-4deg) scale(0.96, 1.05)`, offset: 0.36 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.42}px) rotate(4deg) scale(0.96, 1.05)`, offset: 0.58 },
        { transform: `translate(${dx * 0.16}px, ${dy * 0.16}px) rotate(-3deg) scale(0.96, 1.06)`, offset: 0.78 },
        { transform: "translate(0, -18px) scale(0.95, 1.08)", offset: 0.88 },
        { transform: "translate(0, 0) scale(1.16, 0.82)", offset: 0.94 },
        { transform: "translate(0, 0) scale(1, 1)" }
      ];
    } else {
      /* Saut horizontal bondissant */
      etat = "saut";
      duree = Math.min(1150, 480 + dist * 0.25);
      const inclinaison = dx > 0 ? -8 : 8;
      keyframes = [
        { transform: `translate(${dx}px, ${dy}px) scale(1.12, 0.86)` },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 88}px) rotate(${inclinaison}deg) scale(0.92, 1.12)`, offset: 0.46 },
        { transform: "translate(0, 0) scale(1.15, 0.84)", offset: 0.86 },
        { transform: "translate(0, 0) scale(1, 1)" }
      ];
    }

    dessiner();
    lancer();
    majCadence();

    const anim = wrap.animate(keyframes, {
      duration: duree,
      easing: "cubic-bezier(.22, 1, .36, 1)"
    });
    anim.onfinish = anim.oncancel = () => {
      saut = false;
      etat = "repos";
      dessiner();
      if (visible) majCadence();
      else arreter();
      etincelles(["#d9a066", "#ffe2b8", "#ffffff"]);
      dire(texte, coeur);
      if (onArrive) onArrive();
    };
  };

  /* Interaction maison du chat : entre dedans, prévient si on le dérange, griffe au 5e clic >:( */
  const AVERTISSEMENTS = [
    "Hé ! Je me repose dans ma maison, laisse-moi dormir...",
    "Arrête de toquer ! Je t'avais prévenu...",
    "Dernier avertissement, je sors les griffes !",
    "GRRR ! Encore un clic et tu vas le regretter !"
  ];

  const gererMaison = (cible) => {
    if (!cible) return;
    if (fache) {
      if (cible !== wrap.parentElement) cible.append(wrap);
      dansMaison = true;
      cv.classList.add("chat-dedans");
      emettreMaisonEtat();
      dire("Laisse-moi ! Je ne t'aide plus >:(", false);
      return;
    }
    if (!dansMaison) {
      aller(cible, "Je rentre faire une sieste dans ma maison ! 💤", true, () => {
        dansMaison = true;
        derangements = 0;
        cv.classList.add("chat-dedans");
        emettreMaisonEtat();
      });
      return;
    }
    derangements += 1;
    const btnCabane = document.getElementById("cabane-btn");
    if (btnCabane) {
      btnCabane.classList.remove("cabane-secoue");
      void btnCabane.offsetWidth;
      btnCabane.classList.add("cabane-secoue");
    }
    if (derangements < 5) {
      dire(AVERTISSEMENTS[derangements - 1], false);
    } else {
      fache = true;
      try { sessionStorage.setItem("chat-fache", "1"); } catch {}
      emettreMaisonEtat();
      declencherGriffure();
      dire("SHHH ! *GRIFFE* >:( C'est fini, je ne t'aide plus !", false);
    }
  };

  /* Un clic sur une carte : le chat y saute/grimpe et commente */
  document.querySelectorAll(".projet-card").forEach((c) => {
    c.addEventListener("click", (e) => {
      if (e.target.closest("a, .chat-wrap")) return;
      aller(c, c.dataset.chat);
    });
  });

  /* Le reste du site peut parler au chat */
  document.addEventListener("chat:aller", (e) => aller(e.detail.cible, e.detail.texte, e.detail.coeur));
  document.addEventListener("chat:dire", (e) => {
    if (fache) { dire("Non. Je boude >:(", false); return; }
    dire(e.detail.texte, e.detail.coeur);
  });
  document.addEventListener("chat:maison", (e) => gererMaison(e.detail?.cible));

  if (fache) {
    const cz = document.getElementById("cabane-zone");
    if (cz) {
      cz.append(wrap);
      dansMaison = true;
      cv.classList.add("chat-dedans");
      emettreMaisonEtat();
    }
  }

  dessiner();
  if (!calme && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible || saut) lancer();
      else arreter();
    }).observe(cv);
    setTimeout(() => { if (!touche) dire("Cliquez sur une carte pour explorer."); }, 6000);
  }
})();
