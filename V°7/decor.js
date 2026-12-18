(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };
  const sol = $("#sol");
  if (!sol) return;
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chat = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail }));

  /* URL de l'API FastAPI (base PostgreSQL partagée Render pour tous les appareils) */
  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";

  let graine = 7;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;

  const tuile = (l, h, dessin) => {
    const c = document.createElement("canvas");
    c.width = l; c.height = h;
    dessin(c.getContext("2d"));
    return c.toDataURL();
  };

  /* ===== Sol saisonnier (mis en cache par saison pour éviter les recalculs) ===== */
  const cacheSol = new Map();
  const dessinerSol = (saison) => {
    let urls = cacheSol.get(saison);
    if (!urls) {
      graine = 7;
      const estHiver = saison === "hiver";
      const herbe = tuile(16, 8, (g) => {
        for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
          if (y === 0 && alea() < 0.35) continue;
          let c;
          if (estHiver) {
            c = y < 3 ? (alea() < 0.3 ? "#dceeff" : "#ffffff") : (y === 3 ? (alea() < 0.5 ? "#ffffff" : "#7a4b24") : (alea() < 0.3 ? "#6b3f1d" : "#7a4b24"));
          } else if (saison === "automne") {
            c = y < 3 ? (alea() < 0.35 ? "#b5651d" : "#d4882a") : (y === 3 ? (alea() < 0.5 ? "#d4882a" : "#7a4b24") : (alea() < 0.3 ? "#6b3f1d" : "#7a4b24"));
          } else {
            c = y < 3 ? (alea() < 0.35 ? "#3f9b3a" : "#58b947") : (y === 3 ? (alea() < 0.5 ? "#58b947" : "#7a4b24") : (alea() < 0.3 ? "#6b3f1d" : "#7a4b24"));
          }
          g.fillStyle = c; g.fillRect(x, y, 1, 1);
        }
      });
      const terre = tuile(16, 16, (g) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const r = alea();
          g.fillStyle = r < 0.18 ? "#6b3f1d" : r < 0.3 ? "#8d5a2e" : r > 0.985 ? "#a8a29a" : "#7a4b24";
          g.fillRect(x, y, 1, 1);
        }
      });
      urls = { herbe, terre };
      cacheSol.set(saison, urls);
    }
    sol.style.setProperty("--herbe", `url(${urls.herbe})`);
    sol.style.setProperty("--terre", `url(${urls.terre})`);
  };

  /* ===== Plusieurs arbres pixel-art ===== */
  const arbres = $$("canvas.arbre");
  const dessinerUnArbre = (cv, saison, variante) => {
    graine = 19 + variante * 37;
    const g = cv.getContext("2d");
    g.clearRect(0, 0, 16, 24);
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

    if (saison === "hiver") {
      R("#6b4423", 6, 19, 4, 5); R("#4a2d14", 9, 19, 1, 5);
      for (let y = 3; y <= 18; y++) {
        const demi = Math.floor((y - 2) * 0.45) + 1;
        for (let x = 8 - demi; x <= 7 + demi; x++) {
          if (x < 0 || x >= 16) continue;
          const bord = x === 8 - demi || x === 7 + demi;
          R(bord && alea() < 0.55 ? "#e8f6ff" : (y % 4 === 0 && alea() < 0.35 ? "#1b5e3a" : "#247a4c"), x, y);
        }
      }
      if (variante === 0) {
        R("#ffd166", 7, 0, 2, 2); R("#fff3b0", 7, 0, 1, 1);
        R("#ffd166", 6, 1, 1, 1); R("#ffd166", 9, 1, 1, 1);
        [[6, 8, "#e63946"], [9, 10, "#ffd166"], [5, 13, "#4cc9f0"], [10, 14, "#e63946"], [7, 16, "#ffd166"]].forEach(([x, y, c]) => R(c, x, y));
      } else {
        R("#ffffff", 7, 2, 2, 1);
        if (variante === 2) [[7, 9, "#ffd166"], [9, 14, "#e63946"]].forEach(([x, y, c]) => R(c, x, y));
      }
      return;
    }

    R("#6b4423", 6, 14, 4, 10); R("#8a5a2e", 6, 14, 1, 10); R("#4a2d14", 9, 14, 1, 10);
    R("#6b4423", 5, 23); R("#4a2d14", 10, 23);
    const pal = saison === "automne"
      ? (variante % 2 ? ["#f9c74f", "#f8961e", "#f3722c", "#9e3b1b"] : ["#f4a261", "#e76f51", "#d65a31", "#9e3b1b"])
      : (variante % 2 ? ["#8ce063", "#57ba47", "#3d9438", "#276629"] : ["#7fd45a", "#4fb043", "#3a8f37", "#2a6e2c"]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = (x - 7.5) / 8, dy = (y - 7.5) / 8;
      if (dx * dx + dy * dy > 1) continue;
      const l = (dx + dy) * 0.5 + (alea() - 0.5) * 0.5;
      R(l < -0.35 ? pal[0] : l < 0.1 ? pal[1] : l < 0.45 ? pal[2] : pal[3], x, y);
    }
    if (saison === "printemps") [[4, 5], [10, 8], [6, 11], [9, 4]].forEach(([x, y]) => R("#ffb3c6", x, y));
    else if (saison === "ete" && variante % 2 === 0) [[4, 6], [10, 9], [7, 11]].forEach(([x, y]) => R("#e63946", x, y));
  };
  const dessinerArbres = (saison) => {
    arbres.forEach((cv, idx) => {
      if (cv.dataset.qrActive === "1") return;
      dessinerUnArbre(cv, saison, Number(cv.dataset.arbre ?? idx));
    });
  };

  /* ===== Arbre tout à gauche -> se transforme en QR code (10 à 20 s) + petit caillou bavard ===== */
  const qrTimers = new WeakMap();
  const arbreQr = $("#arbre-qr");
  if (arbreQr) {
    const idx = Number(arbreQr.dataset.arbre ?? 1);
    arbreQr.tabIndex = 0;
    arbreQr.setAttribute("role", "button");
    arbreQr.setAttribute("aria-label", "Cliquer sur l'arbre tout à gauche pour afficher le QR code du portfolio");
    const transformerEnQr = () => {
      if (arbreQr.dataset.qrActive === "1") return;
      arbreQr.dataset.qrActive = "1";
      const img = document.createElement("img");
      img.src = "qr-portfolio.png";
      img.alt = "QR code du portfolio de Unjoueur001";
      img.className = "arbre-qr";
      img.width = 112;
      img.height = 132;
      arbreQr.replaceWith(img);

      const dureeMs = 10000 + Math.floor(Math.random() * 10001); /* 10 à 20 secondes */
      const restaurer = () => {
        clearTimeout(qrTimers.get(arbreQr));
        if (img.isConnected) img.replaceWith(arbreQr);
        delete arbreQr.dataset.qrActive;
        dessinerUnArbre(arbreQr, saisonCourante, idx);
      };
      img.addEventListener("click", restaurer);
      qrTimers.set(arbreQr, setTimeout(restaurer, dureeMs));
    };
    arbreQr.addEventListener("click", transformerEnQr);
    arbreQr.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); transformerEnQr(); }
    });
  }

  /* Petit caillou à côté de l'arbre QR code */
  const caillouCv = $("#caillou-qr-cv");
  if (caillouCv) {
    const g = caillouCv.getContext("2d");
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    R("#4b5563", 3, 2, 6, 1);
    R("#6b7280", 2, 3, 8, 5);
    R("#9ca3af", 3, 3, 4, 2);
    R("#374151", 2, 7, 8, 2);
    R("#111827", 4, 5, 1, 1);
    R("#111827", 7, 5, 1, 1);
  }
  const caillouBtn = $("#caillou-qr-btn");
  const bulleCaillou = $("#bulle-caillou-qr");
  let timerCaillou = null;
  caillouBtn?.addEventListener("click", () => {
    if (!bulleCaillou) return;
    bulleCaillou.textContent = "C'est pas un arbre, c'est un QR code sauvage !";
    bulleCaillou.classList.remove("on");
    void bulleCaillou.offsetWidth;
    bulleCaillou.classList.add("on");
    clearTimeout(timerCaillou);
    timerCaillou = setTimeout(() => bulleCaillou.classList.remove("on"), 3800);
  });

  /* ===== Grande maison du chat (32x28 pixels) ===== */
  const cabane = $("#cabane");
  const dessinerCabane = (saison) => {
    if (!cabane) return;
    const g = cabane.getContext("2d");
    g.clearRect(0, 0, 32, 28);
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const estHiver = saison === "hiver";

    /* Cheminée + fumée */
    R("#7c3f2c", 22, 2, 4, 10); R("#5c2d1e", 25, 2, 1, 10);
    if (estHiver) {
      R("#ffffff", 22, 2, 4, 1);
      R("rgba(255,255,255,0.65)", 23, 0, 2, 1);
      R("rgba(255,255,255,0.4)", 24, 1, 2, 1);
    }

    /* Toit pointu plus grand */
    for (let y = 0; y < 10; y++) {
      const x0 = Math.max(1, 15 - y * 1.5 | 0);
      const w = Math.min(30, 2 + y * 3);
      R(estHiver && y < 3 ? "#ffffff" : (y % 2 ? "#7a3022" : "#963d2d"), x0, 4 + y, w, 1);
    }
    if (estHiver) R("#e8f6ff", 1, 13, 30, 1);

    /* Façade en bois */
    R("#a6704b", 4, 14, 24, 14);
    R("#7f5539", 4, 14, 2, 14); R("#7f5539", 26, 14, 2, 14);
    R("#8f5d3b", 6, 14, 20, 1);
    for (let y = 17; y < 28; y += 3) R("#8f5d3b", 6, y, 20, 1);

    /* Grande porte cintrée avec paillasson */
    R("#3b1d0a", 13, 18, 6, 10);
    R("#582f0e", 14, 19, 4, 9);
    R("#ffd166", 17, 23, 1, 1);
    R("#d9a066", 12, 27, 8, 1);

    /* Deux fenêtres lumineuses + volets */
    const lumiere = estHiver ? "#ffd166" : (saison === "automne" ? "#ffbe6b" : "#a7f3d0");
    [[7, 17], [21, 17]].forEach(([fx, fy]) => {
      R("#3b1d0a", fx, fy, 4, 4);
      R(lumiere, fx + 1, fy + 1, 2, 2);
      R("#fffdf5", fx + 1, fy + 1, 1, 1);
      R("#5c2d1e", fx, fy + 4, 4, 1);
    });

    /* Petite lucarne dans le pignon */
    R("#3b1d0a", 15, 9, 2, 2);
    R(lumiere, 15, 9, 2, 2);
  };

  $("#cabane-btn")?.addEventListener("click", () => {
    chat("chat:aller", { cible: $("#cabane-zone"), texte: "Bien au chaud à côté de ma maison !", coeur: true });
  });
  $("#troll-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    chat("chat:dire", { texte: "Je t'avais dit de ne pas cliquer !", coeur: false });
  });

  /* ===== Pierre le caillou : dialogues saisonniers (bulle style caillou) ===== */
  const PIERRE_DIALOGUES = {
    hiver: [
      "Brrr... j'ai trop froid, mon eau a gelé !",
      "Gla-gla ! Un peu de soleil ne ferait pas de mal...",
      "Mes cailloux claquent des dents tellement il fait froid !"
    ],
    ete: [
      "Ouf, j'ai trop chaud ! Toute mon eau s'est évaporée...",
      "Pfiou, je cuis au soleil comme un galet sur la plage !",
      "Il fait une chaleur de four aujourd'hui !"
    ],
    printemps: [
      "Je suis trop content ! Le printemps est là et ma fontaine coule !",
      "Quel beau temps, je me sens super bien !",
      "Vive le printemps, l'eau est toute fraîche !"
    ],
    automne: [
      "Je suis encore trop content ! J'adore les feuilles d'automne !",
      "L'automne c'est parfait, ni trop chaud ni trop froid !",
      "Tout va bien pour un caillou heureux !"
    ]
  };
  const pierreBtn = $("#pierre-btn");
  const bullePierre = $("#bulle-pierre");
  let timerPierre = null, dernierePierre = -1;
  const faireParlerPierre = () => {
    if (!bullePierre) return;
    const phrases = PIERRE_DIALOGUES[saisonCourante] || PIERRE_DIALOGUES.hiver;
    let idx;
    do { idx = Math.floor(Math.random() * phrases.length); } while (idx === dernierePierre && phrases.length > 1);
    dernierePierre = idx;
    bullePierre.textContent = phrases[idx];
    bullePierre.classList.remove("on");
    void bullePierre.offsetWidth;
    bullePierre.classList.add("on");
    clearTimeout(timerPierre);
    timerPierre = setTimeout(() => bullePierre.classList.remove("on"), 3600);
  };
  pierreBtn?.addEventListener("click", faireParlerPierre);

  /* ===== Météo & particules optimisées (pause hors onglet) ===== */
  const GALERIE_SAISONS = {
    hiver: { src: "hiver.jpg", alt: "Biome polaire enneigé avec ours polaires et soleil bas dans Minecraft" },
    printemps: { src: "2026-12-08_18.38.32.webp", alt: "Plaines verdoyantes baignées par les rayons du matin" },
    ete: { src: "2026-12-08_18.05.18.webp", alt: "Coucher de soleil doré dans les nuages" },
    automne: { src: "2026-12-08_18.38.12.webp", alt: "Lumière dorée filtrant à travers la forêt" }
  };
  const GIF_SAISONS = {
    hiver: { src: "pierre-hiver.gif", alt: "Pierre le caillou fontaine en hiver, avec son eau gelée" },
    printemps: { src: "pierre-printemps.gif", alt: "Pierre le caillou fontaine au printemps, avec de l'eau qui coule" },
    ete: { src: "pierre-ete.gif", alt: "Pierre le caillou fontaine en été, au sec sous le soleil" },
    automne: { src: "pierre-automne.gif", alt: "Pierre le caillou fontaine en automne, entouré de teintes automnales" }
  };
  const galerieImg = $("#galerie-apercu");
  const pierreZone = $("#pierre-zone");
  const pierreGif = $("#pierre-gif");
  const neigeCv = $("#neige");
  let flocons = [], neigeRaf = null, saisonCourante = "hiver";

  const majParticules = (saison) => {
    saisonCourante = saison;
    if (!neigeCv) return;
    if (neigeRaf) { cancelAnimationFrame(neigeRaf); neigeRaf = null; }
    const ctx = neigeCv.getContext("2d");
    if (calme) { ctx.clearRect(0, 0, neigeCv.width, neigeCv.height); return; }
    const redim = () => { neigeCv.width = innerWidth; neigeCv.height = innerHeight; };
    redim();
    const count = Math.round((saison === "hiver" ? 75 : 34) * (innerWidth <= 820 ? 0.45 : 1));
    flocons = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      r: saison === "hiver" ? 1.4 + Math.random() * 2.6 : 2 + Math.random() * 2.3,
      vy: saison === "ete" ? -0.3 - Math.random() * 0.45 : 0.55 + Math.random() * 1.2,
      vx: (Math.random() - 0.5) * 0.65, a: 0.45 + Math.random() * 0.5
    }));
    const couleur = (f) => saison === "hiver" ? `rgba(255,255,255,${f.a})` : saison === "printemps" ? `rgba(255,183,197,${f.a})` : saison === "ete" ? `rgba(253,224,71,${f.a * 0.85})` : `rgba(244,140,6,${f.a})`;
    let last = 0;
    const boucle = (now) => {
      neigeRaf = requestAnimationFrame(boucle);
      if (document.hidden || now - last < 33) return; /* ~30 FPS pour économiser CPU/batterie */
      last = now;
      if (neigeCv.width !== innerWidth || neigeCv.height !== innerHeight) redim();
      ctx.clearRect(0, 0, neigeCv.width, neigeCv.height);
      for (const f of flocons) {
        f.y += f.vy * 1.6; f.x += (f.vx + Math.sin(f.y * 0.02) * 0.35) * 1.6;
        if (f.y > neigeCv.height + 6) { f.y = -6; f.x = Math.random() * neigeCv.width; }
        if (f.y < -6) { f.y = neigeCv.height + 6; f.x = Math.random() * neigeCv.width; }
        if (f.x > neigeCv.width + 6) f.x = -6;
        if (f.x < -6) f.x = neigeCv.width + 6;
        ctx.fillStyle = couleur(f); ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
    };
    neigeRaf = requestAnimationFrame(boucle);
  };

  /* ===== Animaux pixel-art animés (lapins, renard, oiseaux/papillons) ===== */
  const animauxCv = $("#animaux");
  let animauxRaf = null, sceneVisible = true;
  const initAnimaux = () => {
    if (!animauxCv || calme) return;
    const ctx = animauxCv.getContext("2d");
    const ECHELLE = 3; /* 1 pixel virtuel = 3px CSS pour un rendu pixel-art net et léger */
    let W = 300, H = 68;
    const redim = () => {
      const r = animauxCv.getBoundingClientRect();
      W = Math.max(120, Math.floor(r.width / ECHELLE));
      H = Math.max(54, Math.floor(r.height / ECHELLE));
      if (animauxCv.width !== W || animauxCv.height !== H) {
        animauxCv.width = W; animauxCv.height = H;
      }
    };
    redim();
    addEventListener("resize", redim, { passive: true });

    const entites = [
      { type: "lapin", x: W * 0.18, vx: 0.35, dir: 1, hop: 0, pause: 0, col: "#f5f0e6", oreille: "#f4acb7" },
      { type: "lapin", x: W * 0.74, vx: -0.32, dir: -1, hop: 1.8, pause: 25, col: "#c9b39c", oreille: "#e8b4b8" },
      { type: "renard", x: W * 0.46, vx: 0.28, dir: 1, step: 0, pause: 40 },
      { type: "herisson", x: W * 0.32, vx: 0.18, dir: 1, step: 0, pause: 30 },
      { type: "herisson", x: W * 0.84, vx: -0.16, dir: -1, step: 1, pause: 15 },
      { type: "oiseau", x: W * 0.12, y: 11, vx: 0.55, dir: 1, phase: 0, col: "#60a5fa" },
      { type: "oiseau", x: W * 0.82, y: 17, vx: -0.48, dir: -1, phase: 2.1, col: "#fbbf24" },
      { type: "oiseau", x: W * 0.52, y: 8, vx: 0.42, dir: 1, phase: 4.0, col: "#f472b6" },
      { type: "papillon", x: W * 0.62, y: 26, vx: 0.25, dir: 1, phase: 0.7, col: "#fde047" }
    ];

    const px = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w, h); };

    const dessinerLapin = (a, baseY) => {
      const saut = a.pause > 0 ? 0 : Math.abs(Math.sin(a.hop)) * 4;
      const x = a.x | 0, y = (baseY - 5 - saut) | 0, d = a.dir;
      const ox = d > 0 ? 0 : -1;
      px(a.col, x, y + 2, 4, 3); /* corps */
      px(a.col, x + (d > 0 ? 3 : -1), y + 1, 2, 2); /* tête */
      px(a.col, x + (d > 0 ? 3 : 0), y - 1, 1, 2); /* oreille */
      px(a.oreille, x + (d > 0 ? 4 : -1), y - 1, 1, 2);
      px("#ffffff", x + (d > 0 ? -1 : 4), y + 3, 1, 1); /* queue */
      px("#1f2937", x + (d > 0 ? 4 : -1) + ox * 0, y + 1, 1, 1); /* œil */
    };

    const dessinerRenard = (a, baseY) => {
      const x = a.x | 0, y = (baseY - 6) | 0, d = a.dir;
      const patte = a.pause > 0 ? 0 : (Math.floor(a.step) % 2);
      px("#e76f28", x, y + 2, 6, 3); /* corps */
      px("#e76f28", x + (d > 0 ? 5 : -2), y + 1, 3, 2); /* tête */
      px("#ffffff", x + (d > 0 ? 7 : -2), y + 2, 1, 1); /* museau */
      px("#1f2937", x + (d > 0 ? 6 : -1), y + 1, 1, 1); /* œil */
      px("#3b1d0a", x + (d > 0 ? 5 : 0), y, 1, 1); /* oreille */
      px("#e76f28", x + (d > 0 ? -3 : 6), y + 2, 3, 2); /* queue */
      px("#ffffff", x + (d > 0 ? -3 : 8), y + 2, 1, 1); /* bout queue */
      px("#3b1d0a", x + 1, y + 5 - patte, 1, 1);
      px("#3b1d0a", x + 4, y + 5 - (1 - patte), 1, 1);
    };

    const dessinerHerisson = (a, baseY) => {
      const x = a.x | 0, y = (baseY - 4) | 0, d = a.dir;
      const patte = a.pause > 0 ? 0 : (Math.floor(a.step) % 2);
      px("#5c4033", x, y, 4, 3); /* piquants */
      px("#3e2723", x + 1, y - 1, 2, 1);
      px("#d7b899", x + (d > 0 ? 4 : -1), y + 1, 2, 2); /* museau */
      px("#1f2937", x + (d > 0 ? 5 : -1), y + 1, 1, 1); /* nez/œil */
      px("#3e2723", x + 1, y + 3 - patte, 1, 1);
      px("#3e2723", x + 3, y + 3 - (1 - patte), 1, 1);
    };

    const dessinerPapillon = (a) => {
      if (saisonCourante === "hiver") return;
      const x = a.x | 0, y = (a.y + Math.sin(a.phase) * 4) | 0;
      const ouvert = Math.sin(a.phase * 3.5) > 0;
      const col = saisonCourante === "automne" ? "#fb923c" : (saisonCourante === "printemps" ? "#f472b6" : a.col);
      px("#3b1d0a", x + 1, y, 1, 2);
      if (ouvert) { px(col, x, y, 1, 2); px(col, x + 2, y, 1, 2); }
      else { px(col, x + 1, y - 1, 1, 1); }
    };

    const dessinerOiseau = (a) => {
      const x = a.x | 0, y = (a.y + Math.sin(a.phase * 0.6) * 3) | 0;
      const aile = Math.sin(a.phase * 2.2) > 0 ? -1 : 1;
      const col = saisonCourante === "printemps" ? "#f472b6" : (saisonCourante === "hiver" ? "#bae6fd" : a.col);
      px(col, x, y, 3, 2);
      px("#ffffff", x + 1, y + aile, 1, 1);
      px("#fb923c", x + (a.dir > 0 ? 3 : -1), y, 1, 1); /* bec */
    };

    let last = 0;
    const animer = (now) => {
      animauxRaf = requestAnimationFrame(animer);
      if (!sceneVisible || document.hidden || now - last < 45) return; /* ~22 FPS : fluide en pixel-art et ultra léger */
      last = now;
      ctx.clearRect(0, 0, W, H);
      const baseY = H - 1;

      for (const a of entites) {
        if (a.type === "oiseau" || a.type === "papillon") {
          a.x += a.vx;
          a.phase += a.type === "papillon" ? 0.22 : 0.25;
          if (a.x > W + 8) { a.x = -8; a.y = (a.type === "papillon" ? 20 : 8) + Math.random() * 18; }
          if (a.x < -8) { a.x = W + 8; a.y = (a.type === "papillon" ? 20 : 8) + Math.random() * 18; }
          if (a.type === "papillon") dessinerPapillon(a);
          else dessinerOiseau(a);
          continue;
        }
        if (a.pause > 0) {
          a.pause--;
          if (a.pause === 0 && Math.random() < 0.45) { a.dir *= -1; a.vx = Math.abs(a.vx) * a.dir; }
        } else {
          a.x += a.vx;
          if (a.type === "lapin") a.hop += 0.35;
          else a.step += 0.25;
          if (a.x < 8) { a.x = 8; a.dir = 1; a.vx = Math.abs(a.vx); }
          if (a.x > W - 14) { a.x = W - 14; a.dir = -1; a.vx = -Math.abs(a.vx); }
          if (Math.random() < 0.015) a.pause = 20 + Math.floor(Math.random() * 45);
        }
        if (a.type === "lapin") dessinerLapin(a, baseY);
        else if (a.type === "herisson") dessinerHerisson(a, baseY);
        else dessinerRenard(a, baseY);
      }
    };

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => { sceneVisible = e.isIntersecting; }).observe(animauxCv);
    }
    animauxRaf = requestAnimationFrame(animer);
  };

  /* ===== Gestion des saisons ===== */
  const SAISONS = ["hiver", "printemps", "ete", "automne"];
  const saisonBtns = document.querySelectorAll(".saison-btn");
  const appliquerSaison = (s) => {
    const valide = SAISONS.includes(s) ? s : "hiver";
    document.documentElement.dataset.saison = valide;
    try { localStorage.setItem("saison-theme", valide); } catch {}
    saisonBtns.forEach((b) => {
      const actif = b.dataset.saison === valide;
      b.classList.toggle("active", actif);
      b.setAttribute("aria-pressed", String(actif));
    });
    if (galerieImg && GALERIE_SAISONS[valide]) {
      galerieImg.src = GALERIE_SAISONS[valide].src;
      galerieImg.alt = GALERIE_SAISONS[valide].alt;
    }
    if (pierreGif && GIF_SAISONS[valide]) {
      pierreGif.src = GIF_SAISONS[valide].src;
      pierreGif.alt = GIF_SAISONS[valide].alt;
      pierreGif.hidden = false;
    }
    dessinerSol(valide); dessinerArbres(valide); dessinerCabane(valide); majParticules(valide);
  };
  saisonBtns.forEach((b) => b.addEventListener("click", () => appliquerSaison(b.dataset.saison)));
  let saisonInit = "hiver";
  try { saisonInit = localStorage.getItem("saison-theme") || "hiver"; } catch {}
  /* Déferre les animations non critiques hors écran pour accélérer le chargement initial */
  const demarrerVisuels = () => {
    appliquerSaison(saisonInit);
    initAnimaux();
  };
  if ("requestIdleCallback" in window) requestIdleCallback(demarrerVisuels, { timeout: 600 });
  else setTimeout(demarrerVisuels, 60);

  /* ===== Panneau de visites connecté au backend FastAPI (avec secours local) ===== */
  const odo = $("#odometre");
  const pied = $("#panneau-pied");
  if (odo) {
    const rouleaux = Array.from({ length: 6 }, () => {
      const c = el("span", "chiffre"), r = el("span", "roule");
      for (let n = 0; n < 10; n++) r.append(el("span", null, String(n)));
      c.append(r); odo.append(c); return r;
    });

    const afficherCompteur = (valeur) => {
      const n = Math.max(0, Math.min(Number(valeur) || 0, 999999));
      odo.setAttribute("aria-label", `${n} visites enregistrées sur le site`);
      const chiffres = [...String(n).padStart(6, "0")];
      const rouler = () => rouleaux.forEach((r, k) => {
        r.style.transitionDelay = `${k * 90}ms`;
        r.style.setProperty("--d", chiffres[k]);
      });
      if (calme) rouler();
      else requestAnimationFrame(() => setTimeout(rouler, 120));
    };

    const compterLocal = () => {
      let total = 1;
      try {
        total = parseInt(localStorage.getItem("visites") || "0", 10) || 0;
        if (!sessionStorage.getItem("visite-comptee")) {
          total += 1; localStorage.setItem("visites", String(total)); sessionStorage.setItem("visite-comptee", "1");
        }
      } catch { total = 1; }
      return total;
    };

    const chargerVisites = (essai = 0) => {
      const dejaCompte = (() => { try { return Boolean(sessionStorage.getItem("visite-api-comptee")); } catch { return false; } })();
      const methode = dejaCompte ? "GET" : "POST";

      fetch(`${API_BASE}/api/visits`, { method: methode })
        .then((res) => {
          if (!res.ok) throw new Error("API error");
          return res.json();
        })
        .then((data) => {
          if (typeof data.total_visits !== "number") throw new Error("Bad payload");
          try { sessionStorage.setItem("visite-api-comptee", "1"); } catch {}
          if (pied) pied.textContent = "global · en direct";
          afficherCompteur(data.total_visits);
        })
        .catch(() => {
          if (essai < 1) {
            setTimeout(() => chargerVisites(essai + 1), 2500);
            return;
          }
          if (pied) pied.textContent = "mode local";
          afficherCompteur(compterLocal());
        });
    };
    chargerVisites();
  }

  /* ===== Boîte aux lettres ===== */
  const dlg = $("#courrier"), btn = $("#boite"), bcv = $("#boite-cv");
  if (!dlg || !btn || !bcv) return;
  const g = bcv.getContext("2d");
  const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  R("#6b4423", 7, 10, 3, 10); R("#4a2d14", 9, 10, 1, 10); R("#8a5a2e", 7, 10, 1, 10);
  R("#2a5ca3", 2, 4, 11, 6); R("#3d7fd1", 2, 4, 11, 5); R("#6aa3ee", 3, 3, 9, 1); R("#6aa3ee", 2, 4, 1, 3);
  R("#1d3f73", 10, 5, 1, 4); R("#e8e8e8", 9, 6); R("#1d3f73", 4, 6, 3, 1);
  R("#c9c9c9", 14, 1, 1, 6); R("#e63946", 12, 1, 2, 3);

  btn.addEventListener("click", () => {
    chat("chat:aller", { cible: $("#boite-zone"), texte: "Un conseil à partager sur GitHub ?" });
    btn.classList.remove("secoue");
    void btn.offsetWidth;
    btn.classList.add("secoue");
    setTimeout(() => dlg.showModal(), calme ? 0 : 450);
  });
  $("#lettre-fermer")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => btn.classList.remove("secoue"));
})();
