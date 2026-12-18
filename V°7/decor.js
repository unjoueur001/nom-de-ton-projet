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
  let estNuitCourante = false;
  let meteoCourante = "clair";
  let chatDansMaison = false;
  let chatFache = false;
  const dessinerCabane = (saison, estNuit = estNuitCourante) => {
    if (!cabane) return;
    const g = cabane.getContext("2d");
    g.clearRect(0, 0, 32, 28);
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const estHiver = saison === "hiver";
    const tempsGris = meteoCourante === "pluie" || meteoCourante === "orage";

    /* Cheminée + fumée */
    R("#7c3f2c", 22, 2, 4, 10); R("#5c2d1e", 25, 2, 1, 10);
    if (estHiver || tempsGris || chatDansMaison) {
      R("rgba(255,255,255,0.7)", 23, 0, 2, 1);
      R("rgba(255,255,255,0.45)", 24, 1, 2, 1);
    }

    /* Toit pointu classique en bois/tuiles (sans oreilles) */
    for (let y = 0; y < 10; y++) {
      const x0 = Math.max(1, 15 - (y * 1.5 | 0));
      const w = Math.min(30, 2 + y * 3);
      R(estHiver && y < 3 ? "#ffffff" : (y % 2 ? "#7a3022" : "#963d2d"), x0, 4 + y, w, 1);
    }
    if (estHiver) R("#e8f6ff", 1, 13, 30, 1);

    /* Façade en bois chaleureux */
    R("#b0764c", 4, 14, 24, 14);
    R("#7f5539", 4, 14, 2, 14); R("#7f5539", 26, 14, 2, 14);
    R("#8f5d3b", 6, 14, 20, 1);
    for (let y = 17; y < 28; y += 3) R("#96623e", 6, y, 20, 1);

    /* Petite enseigne patte de chat 🐾 dans le pignon */
    R("#ffe5b4", 15, 10, 2, 2);
    R("#ffe5b4", 13, 9, 1, 1); R("#ffe5b4", 15, 8, 2, 1); R("#ffe5b4", 18, 9, 1, 1);

    /* Entrée en arche (chatière) avec coussin orange dedans */
    R("#3b1d0a", 13, 19, 6, 9);
    R("#3b1d0a", 14, 18, 4, 1);
    R("#1c0d04", 14, 20, 4, 8);
    R("#ec7d1c", 14, 26, 4, 2);
    R("#ffd166", 15, 26, 2, 1);

    /* Si le chat est rentré dedans : petits yeux qui brillent (ou rouges s'il est fâché >:() */
    if (chatDansMaison) {
      const oeilCol = chatFache ? "#ff3b30" : "#fde047";
      R(oeilCol, 14, 22, 1, 1);
      R(oeilCol, 17, 22, 1, 1);
    }

    /* Deux fenêtres lumineuses + volets */
    const lumiere = (estNuit || tempsGris || estHiver || chatDansMaison) ? "#ffd166" : (saison === "automne" ? "#ffbe6b" : "#a7f3d0");
    [[7, 17], [21, 17]].forEach(([fx, fy]) => {
      R("#3b1d0a", fx, fy, 4, 4);
      R(lumiere, fx + 1, fy + 1, 2, 2);
      R("#fffdf5", fx + 1, fy + 1, 1, 1);
      R("#5c2d1e", fx, fy + 4, 4, 1);
    });

    /* Gamelle rouge de croquettes devant la maison */
    R("#dc2626", 21, 26, 4, 2);
    R("#991b1b", 21, 27, 4, 1);
    R("#a16207", 22, 25, 2, 1);
  };

  document.addEventListener("chat:maison-etat", (e) => {
    chatDansMaison = Boolean(e.detail?.dedans);
    chatFache = Boolean(e.detail?.fache);
    dessinerCabane(saisonCourante, estNuitCourante);
  });

  $("#cabane-btn")?.addEventListener("click", () => {
    chat("chat:maison", { cible: $("#cabane-zone") });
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

    const meteo = meteoCourante;
    const isSmall = innerWidth <= 820;
    const isRain = meteo === "pluie" || meteo === "orage";
    const isWind = meteo === "vent";
    const hasClouds = meteo === "nuages" || meteo === "pluie" || meteo === "orage";
    const hasFog = meteo === "brume";

    const count = Math.round(
      (isRain ? (meteo === "orage" ? 130 : 95) : isWind ? 65 : (saison === "hiver" ? 75 : 34)) * (isSmall ? 0.5 : 1)
    );
    flocons = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: isRain ? 10 + Math.random() * 12 : (saison === "hiver" ? 1.4 + Math.random() * 2.6 : 2 + Math.random() * 2.3),
      vy: isRain ? (meteo === "orage" ? 13 + Math.random() * 5 : 9 + Math.random() * 4) : (saison === "ete" ? -0.3 - Math.random() * 0.45 : 0.55 + Math.random() * 1.2),
      vx: isRain ? -2.2 - Math.random() * 1.2 : isWind ? 6 + Math.random() * 4 : (Math.random() - 0.5) * 0.65,
      a: 0.45 + Math.random() * 0.5
    }));

    const nuages = hasClouds
      ? Array.from({ length: isSmall ? 5 : 9 }, (_, i) => ({
          x: (i / 9) * (innerWidth + 240) - 120,
          y: 28 + (i % 3) * 38 + Math.random() * 18,
          scale: 0.72 + (i % 3) * 0.28,
          vx: (meteo === "orage" ? 0.55 : 0.22) * (0.65 + (i % 3) * 0.35)
        }))
      : [];

    const rafales = isWind
      ? Array.from({ length: 12 }, (_, i) => ({
          x: Math.random() * innerWidth,
          y: 70 + (i / 12) * (innerHeight - 140),
          len: 90 + Math.random() * 120,
          amp: 6 + Math.random() * 10,
          vx: 10 + Math.random() * 8,
          a: 0.14 + Math.random() * 0.22
        }))
      : [];

    const brumes = hasFog
      ? Array.from({ length: 8 }, (_, i) => ({
          x: (i / 8) * (innerWidth + 400) - 200,
          y: innerHeight * (0.24 + (i % 4) * 0.19),
          w: 360 + Math.random() * 280,
          h: 95 + Math.random() * 75,
          vx: (i % 2 ? 0.3 : -0.24)
        }))
      : [];

    let eclairFrames = 0;
    let eclairPts = [];
    let nextEclairAt = performance.now() + 2600 + Math.random() * 4000;

    const dessinerNuage = (n) => {
      const s = n.scale;
      const base = meteo === "orage" ? "rgba(32, 42, 60, 0.76)" : meteo === "pluie" ? "rgba(92, 112, 138, 0.58)" : "rgba(226, 238, 250, 0.52)";
      const mid  = meteo === "orage" ? "rgba(56, 68, 92, 0.80)" : meteo === "pluie" ? "rgba(138, 158, 182, 0.66)" : "rgba(246, 250, 255, 0.72)";
      const top  = meteo === "orage" ? "rgba(86, 100, 128, 0.68)" : meteo === "pluie" ? "rgba(182, 198, 218, 0.62)" : "rgba(255, 255, 255, 0.88)";
      const puffs = [
        [0, 18, 22], [22, 14, 28], [50, 12, 32], [78, 15, 26], [100, 19, 20]
      ];
      ctx.fillStyle = base;
      ctx.beginPath();
      puffs.forEach(([ox, oy, r]) => { ctx.moveTo(n.x + ox * s + r * s, n.y + (oy + 5) * s); ctx.arc(n.x + ox * s, n.y + (oy + 5) * s, r * s, 0, Math.PI * 2); });
      ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath();
      puffs.forEach(([ox, oy, r]) => { ctx.moveTo(n.x + ox * s + r * s * 0.92, n.y + oy * s); ctx.arc(n.x + ox * s, n.y + oy * s, r * s * 0.92, 0, Math.PI * 2); });
      ctx.fill();
      ctx.fillStyle = top;
      ctx.beginPath();
      [[24, 9, 18], [52, 6, 22], [76, 10, 16]].forEach(([ox, oy, r]) => {
        ctx.moveTo(n.x + ox * s + r * s, n.y + oy * s);
        ctx.arc(n.x + ox * s, n.y + oy * s, r * s, 0, Math.PI * 2);
      });
      ctx.fill();
    };

    const couleur = (f) => saison === "hiver" ? `rgba(255,255,255,${f.a})` : saison === "printemps" ? `rgba(255,183,197,${f.a})` : saison === "ete" ? `rgba(253,224,71,${f.a * 0.85})` : `rgba(244,140,6,${f.a})`;
    let last = 0;
    const boucle = (now) => {
      neigeRaf = requestAnimationFrame(boucle);
      if (document.hidden || now - last < 33) return;
      last = now;
      if (neigeCv.width !== innerWidth || neigeCv.height !== innerHeight) redim();
      ctx.clearRect(0, 0, neigeCv.width, neigeCv.height);

      /* Nuages volumétriques doux avec parallaxe */
      if (nuages.length) {
        for (const n of nuages) {
          n.x += n.vx;
          if (n.x > neigeCv.width + 140) n.x = -160;
          dessinerNuage(n);
        }
      }

      /* Brume / brouillard multicouche */
      if (brumes.length) {
        for (const b of brumes) {
          b.x += b.vx;
          if (b.x > neigeCv.width + 100) b.x = -b.w - 60;
          if (b.x < -b.w - 100) b.x = neigeCv.width + 60;
          const grad = ctx.createRadialGradient(b.x + b.w / 2, b.y, 12, b.x + b.w / 2, b.y, b.w / 2);
          grad.addColorStop(0, "rgba(232, 242, 248, 0.36)");
          grad.addColorStop(0.55, "rgba(220, 234, 242, 0.16)");
          grad.addColorStop(1, "rgba(220, 234, 242, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(b.x, b.y - b.h, b.w, b.h * 2);
        }
      }

      /* Rafales de vent ondulantes */
      if (rafales.length) {
        ctx.lineCap = "round";
        for (const r of rafales) {
          r.x += r.vx;
          if (r.x > neigeCv.width + 60) { r.x = -r.len - 40; r.y = 60 + Math.random() * (neigeCv.height - 120); }
          const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.len, r.y);
          grad.addColorStop(0, "rgba(255,255,255,0)");
          grad.addColorStop(0.5, `rgba(255,255,255,${r.a})`);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.bezierCurveTo(
            r.x + r.len * 0.33, r.y - r.amp,
            r.x + r.len * 0.66, r.y + r.amp,
            r.x + r.len, r.y - r.amp * 0.4
          );
          ctx.stroke();
        }
      }

      /* Particules (pluie en profondeur ou saison) */
      if (isRain) {
        ctx.lineCap = "round";
        for (let pass = 0; pass < 2; pass++) {
          ctx.lineWidth = pass === 0 ? 1 : (meteo === "orage" ? 2 : 1.6);
          ctx.strokeStyle = pass === 0 ? "rgba(170, 210, 245, 0.32)" : "rgba(205, 234, 255, 0.7)";
          ctx.beginPath();
          for (let idx = pass; idx < flocons.length; idx += 2) {
            const f = flocons[idx];
            const spd = pass === 0 ? 0.7 : 1.15;
            f.y += f.vy * spd; f.x += f.vx * spd;
            if (f.y > neigeCv.height + 18) { f.y = -18; f.x = Math.random() * (neigeCv.width + 140); }
            if (f.x < -24) f.x = neigeCv.width + 14;
            ctx.moveTo(f.x, f.y);
            ctx.lineTo(f.x + f.vx * 1.3 * spd, f.y + f.r * spd);
          }
          ctx.stroke();
        }
      } else {
        for (const f of flocons) {
          f.y += f.vy * (isWind ? 1.15 : 1.6);
          f.x += (f.vx + Math.sin(f.y * 0.02) * (isWind ? 1.4 : 0.35)) * 1.6;
          if (f.y > neigeCv.height + 6) { f.y = -6; f.x = Math.random() * neigeCv.width; }
          if (f.y < -6) { f.y = neigeCv.height + 6; f.x = Math.random() * neigeCv.width; }
          if (f.x > neigeCv.width + 6) f.x = -6;
          if (f.x < -6) f.x = neigeCv.width + 6;
          ctx.fillStyle = couleur(f); ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        }
      }

      /* Éclairs d'orage ramifiés avec lueur */
      if (meteo === "orage") {
        if (now >= nextEclairAt) {
          eclairFrames = 6;
          let lx = neigeCv.width * (0.15 + Math.random() * 0.7);
          let ly = 0;
          eclairPts = [[lx, ly]];
          for (let seg = 0; seg < 7; seg++) {
            lx += (Math.random() - 0.5) * 65;
            ly += neigeCv.height * 0.085;
            eclairPts.push([lx, ly]);
          }
          nextEclairAt = now + 3800 + Math.random() * 5500;
        }
        if (eclairFrames > 0 && eclairPts.length > 1) {
          ctx.fillStyle = `rgba(225, 240, 255, ${eclairFrames * 0.045})`;
          ctx.fillRect(0, 0, neigeCv.width, neigeCv.height);
          ctx.save();
          ctx.shadowColor = "#93c5fd";
          ctx.shadowBlur = 16;
          ctx.strokeStyle = "#fef9c3";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(eclairPts[0][0], eclairPts[0][1]);
          for (let k = 1; k < eclairPts.length; k++) ctx.lineTo(eclairPts[k][0], eclairPts[k][1]);
          ctx.stroke();
          /* Petite branche secondaire */
          const mid = eclairPts[3];
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mid[0], mid[1]);
          ctx.lineTo(mid[0] + 34, mid[1] + 36);
          ctx.lineTo(mid[0] + 18, mid[1] + 68);
          ctx.stroke();
          ctx.restore();
          eclairFrames -= 1;
        }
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

  /* ===== Système Jour / Nuit saisonnier en temps réel ===== */
  const borner = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpArr = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const rgb = (c) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;
  const rgba = (c) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${c[3].toFixed(3)})`;

  /* Horaires solaires et palettes lumineuses propres à chaque saison */
  const CYCLE_SAISONS = {
    hiver: {
      lever: 8.25,
      coucher: 17.0,
      etapes: {
        nuit: {
          haut: [6, 13, 30], milieu: [11, 24, 48], bas: [16, 35, 62],
          halo: [148, 197, 255, 0.24], halo2: [96, 165, 250, 0.12],
          astreHalo: [186, 224, 255, 0.34], voile: [120, 170, 255, 0.12],
          teinteHaut: [8, 18, 45, 0.22], teinteBas: [15, 30, 60, 0.14],
          nav: [7, 16, 34, 0.84], brillance: 0.72, saturation: 0.86, etoiles: 0.95,
          ombreSoleil: [255, 190, 120, 0.7], ombreLune: [186, 224, 255, 0.85]
        },
        aube: {
          haut: [28, 40, 78], milieu: [86, 74, 114], bas: [180, 118, 124],
          halo: [255, 176, 138, 0.36], halo2: [165, 180, 252, 0.18],
          astreHalo: [255, 186, 146, 0.5], voile: [255, 182, 145, 0.16],
          teinteHaut: [90, 65, 115, 0.1], teinteBas: [230, 140, 120, 0.14],
          nav: [28, 36, 66, 0.8], brillance: 0.92, saturation: 1.06, etoiles: 0.32,
          ombreSoleil: [255, 158, 112, 0.88], ombreLune: [186, 224, 255, 0.5]
        },
        matin: {
          haut: [26, 72, 112], milieu: [48, 112, 152], bas: [104, 154, 184],
          halo: [255, 228, 178, 0.34], halo2: [147, 197, 253, 0.2],
          astreHalo: [255, 236, 192, 0.48], voile: [224, 240, 255, 0.12],
          teinteHaut: [180, 220, 255, 0.06], teinteBas: [255, 232, 196, 0.08],
          nav: [18, 52, 82, 0.76], brillance: 1.03, saturation: 1.0, etoiles: 0,
          ombreSoleil: [255, 224, 150, 0.88], ombreLune: [186, 224, 255, 0.2]
        },
        jour: {
          haut: [28, 86, 134], milieu: [56, 126, 170], bas: [112, 166, 196],
          halo: [238, 248, 255, 0.38], halo2: [147, 197, 253, 0.22],
          astreHalo: [255, 246, 214, 0.52], voile: [220, 242, 255, 0.14],
          teinteHaut: [200, 232, 255, 0.05], teinteBas: [224, 242, 254, 0.06],
          nav: [16, 56, 90, 0.74], brillance: 1.08, saturation: 1.02, etoiles: 0,
          ombreSoleil: [255, 240, 185, 0.9], ombreLune: [186, 224, 255, 0.1]
        },
        soiree: {
          haut: [32, 62, 104], milieu: [84, 92, 130], bas: [176, 124, 114],
          halo: [255, 194, 128, 0.38], halo2: [192, 132, 252, 0.16],
          astreHalo: [255, 192, 130, 0.52], voile: [255, 192, 132, 0.15],
          teinteHaut: [60, 72, 112, 0.08], teinteBas: [240, 152, 108, 0.14],
          nav: [26, 44, 78, 0.78], brillance: 0.98, saturation: 1.08, etoiles: 0.1,
          ombreSoleil: [255, 168, 96, 0.9], ombreLune: [186, 224, 255, 0.3]
        },
        crepuscule: {
          haut: [20, 28, 66], milieu: [76, 54, 98], bas: [168, 92, 102],
          halo: [251, 146, 110, 0.36], halo2: [129, 140, 248, 0.18],
          astreHalo: [249, 146, 112, 0.46], voile: [232, 130, 118, 0.16],
          teinteHaut: [30, 26, 68, 0.16], teinteBas: [212, 106, 98, 0.16],
          nav: [22, 24, 56, 0.82], brillance: 0.84, saturation: 1.05, etoiles: 0.55,
          ombreSoleil: [249, 115, 80, 0.86], ombreLune: [186, 224, 255, 0.72]
        }
      }
    },
    printemps: {
      lever: 6.75,
      coucher: 20.25,
      etapes: {
        nuit: {
          haut: [10, 24, 32], milieu: [16, 42, 46], bas: [22, 58, 54],
          halo: [167, 243, 208, 0.2], halo2: [196, 181, 253, 0.12],
          astreHalo: [210, 236, 255, 0.32], voile: [120, 185, 220, 0.1],
          teinteHaut: [10, 22, 38, 0.2], teinteBas: [16, 40, 44, 0.14],
          nav: [10, 26, 30, 0.82], brillance: 0.75, saturation: 0.9, etoiles: 0.9,
          ombreSoleil: [255, 198, 160, 0.75], ombreLune: [204, 232, 255, 0.82]
        },
        aube: {
          haut: [52, 62, 108], milieu: [132, 92, 128], bas: [218, 146, 150],
          halo: [255, 188, 198, 0.38], halo2: [253, 224, 171, 0.2],
          astreHalo: [255, 196, 186, 0.52], voile: [255, 190, 196, 0.16],
          teinteHaut: [96, 72, 120, 0.08], teinteBas: [248, 168, 174, 0.14],
          nav: [46, 48, 82, 0.78], brillance: 0.96, saturation: 1.08, etoiles: 0.25,
          ombreSoleil: [255, 176, 152, 0.88], ombreLune: [204, 232, 255, 0.45]
        },
        matin: {
          haut: [26, 98, 114], milieu: [48, 134, 132], bas: [102, 168, 146],
          halo: [255, 236, 182, 0.36], halo2: [249, 168, 212, 0.16],
          astreHalo: [255, 240, 190, 0.5], voile: [255, 242, 214, 0.12],
          teinteHaut: [150, 230, 220, 0.05], teinteBas: [255, 228, 196, 0.08],
          nav: [18, 66, 74, 0.74], brillance: 1.05, saturation: 1.05, etoiles: 0,
          ombreSoleil: [255, 226, 134, 0.88], ombreLune: [204, 232, 255, 0.15]
        },
        jour: {
          haut: [24, 110, 132], milieu: [46, 146, 144], bas: [92, 176, 144],
          halo: [255, 245, 200, 0.4], halo2: [167, 243, 208, 0.22],
          astreHalo: [255, 246, 204, 0.54], voile: [250, 252, 228, 0.12],
          teinteHaut: [180, 240, 245, 0.04], teinteBas: [215, 250, 230, 0.05],
          nav: [16, 72, 82, 0.72], brillance: 1.1, saturation: 1.06, etoiles: 0,
          ombreSoleil: [255, 236, 150, 0.92], ombreLune: [204, 232, 255, 0.1]
        },
        soiree: {
          haut: [38, 86, 112], milieu: [108, 108, 128], bas: [198, 138, 126],
          halo: [255, 196, 142, 0.38], halo2: [244, 114, 182, 0.18],
          astreHalo: [255, 194, 146, 0.52], voile: [255, 194, 150, 0.15],
          teinteHaut: [86, 80, 118, 0.08], teinteBas: [244, 162, 132, 0.14],
          nav: [34, 58, 78, 0.76], brillance: 1.0, saturation: 1.1, etoiles: 0.08,
          ombreSoleil: [255, 166, 110, 0.9], ombreLune: [204, 232, 255, 0.25]
        },
        crepuscule: {
          haut: [30, 34, 72], milieu: [96, 58, 104], bas: [192, 102, 118],
          halo: [251, 146, 132, 0.36], halo2: [167, 139, 250, 0.2],
          astreHalo: [251, 146, 138, 0.46], voile: [238, 134, 148, 0.16],
          teinteHaut: [38, 30, 74, 0.15], teinteBas: [216, 114, 126, 0.16],
          nav: [28, 28, 60, 0.8], brillance: 0.86, saturation: 1.06, etoiles: 0.52,
          ombreSoleil: [248, 113, 113, 0.86], ombreLune: [204, 232, 255, 0.7]
        }
      }
    },
    ete: {
      lever: 5.75,
      coucher: 21.75,
      etapes: {
        nuit: {
          haut: [8, 18, 40], milieu: [14, 34, 64], bas: [18, 52, 80],
          halo: [125, 211, 252, 0.22], halo2: [253, 224, 71, 0.1],
          astreHalo: [210, 234, 255, 0.34], voile: [110, 175, 245, 0.11],
          teinteHaut: [8, 18, 48, 0.2], teinteBas: [14, 36, 68, 0.13],
          nav: [8, 20, 42, 0.82], brillance: 0.76, saturation: 0.92, etoiles: 0.92,
          ombreSoleil: [255, 200, 96, 0.78], ombreLune: [210, 234, 255, 0.84]
        },
        aube: {
          haut: [38, 66, 114], milieu: [118, 96, 124], bas: [224, 152, 98],
          halo: [255, 204, 120, 0.42], halo2: [251, 146, 60, 0.2],
          astreHalo: [255, 206, 126, 0.56], voile: [255, 202, 124, 0.17],
          teinteHaut: [76, 78, 120, 0.08], teinteBas: [251, 174, 98, 0.14],
          nav: [34, 52, 84, 0.76], brillance: 0.98, saturation: 1.1, etoiles: 0.2,
          ombreSoleil: [255, 178, 76, 0.92], ombreLune: [210, 234, 255, 0.4]
        },
        matin: {
          haut: [16, 102, 148], milieu: [34, 142, 176], bas: [86, 178, 190],
          halo: [255, 238, 156, 0.42], halo2: [56, 189, 248, 0.22],
          astreHalo: [255, 238, 162, 0.56], voile: [255, 242, 186, 0.14],
          teinteHaut: [150, 224, 255, 0.04], teinteBas: [255, 234, 168, 0.08],
          nav: [14, 70, 102, 0.72], brillance: 1.08, saturation: 1.08, etoiles: 0,
          ombreSoleil: [255, 224, 102, 0.94], ombreLune: [210, 234, 255, 0.12]
        },
        jour: {
          haut: [14, 108, 160], milieu: [32, 148, 188], bas: [78, 182, 198],
          halo: [255, 244, 176, 0.45], halo2: [56, 189, 248, 0.24],
          astreHalo: [255, 246, 182, 0.6], voile: [255, 248, 206, 0.15],
          teinteHaut: [175, 234, 255, 0.04], teinteBas: [255, 242, 186, 0.06],
          nav: [12, 74, 110, 0.7], brillance: 1.12, saturation: 1.1, etoiles: 0,
          ombreSoleil: [255, 232, 110, 0.96], ombreLune: [210, 234, 255, 0.08]
        },
        soiree: {
          haut: [28, 78, 122], milieu: [112, 104, 126], bas: [222, 142, 78],
          halo: [255, 188, 86, 0.44], halo2: [249, 115, 22, 0.2],
          astreHalo: [255, 184, 88, 0.58], voile: [255, 186, 98, 0.18],
          teinteHaut: [64, 72, 112, 0.08], teinteBas: [249, 152, 72, 0.16],
          nav: [28, 54, 86, 0.76], brillance: 1.02, saturation: 1.14, etoiles: 0.06,
          ombreSoleil: [255, 154, 52, 0.95], ombreLune: [210, 234, 255, 0.2]
        },
        crepuscule: {
          haut: [26, 30, 74], milieu: [108, 54, 92], bas: [214, 102, 74],
          halo: [251, 132, 72, 0.42], halo2: [168, 85, 247, 0.18],
          astreHalo: [249, 126, 74, 0.5], voile: [244, 124, 84, 0.18],
          teinteHaut: [34, 24, 72, 0.16], teinteBas: [224, 102, 68, 0.18],
          nav: [26, 24, 58, 0.8], brillance: 0.88, saturation: 1.12, etoiles: 0.5,
          ombreSoleil: [249, 98, 48, 0.9], ombreLune: [210, 234, 255, 0.72]
        }
      }
    },
    automne: {
      lever: 7.5,
      coucher: 18.5,
      etapes: {
        nuit: {
          haut: [22, 14, 24], milieu: [40, 24, 32], bas: [58, 34, 32],
          halo: [251, 191, 136, 0.2], halo2: [165, 180, 252, 0.12],
          astreHalo: [236, 214, 196, 0.32], voile: [150, 140, 195, 0.11],
          teinteHaut: [22, 14, 34, 0.22], teinteBas: [46, 26, 28, 0.15],
          nav: [24, 15, 22, 0.84], brillance: 0.74, saturation: 0.9, etoiles: 0.92,
          ombreSoleil: [255, 168, 92, 0.78], ombreLune: [236, 214, 196, 0.82]
        },
        aube: {
          haut: [58, 38, 62], milieu: [128, 72, 68], bas: [210, 128, 82],
          halo: [255, 174, 102, 0.4], halo2: [245, 158, 11, 0.18],
          astreHalo: [255, 178, 108, 0.54], voile: [255, 178, 112, 0.17],
          teinteHaut: [76, 46, 72, 0.1], teinteBas: [234, 136, 80, 0.16],
          nav: [48, 30, 44, 0.78], brillance: 0.94, saturation: 1.1, etoiles: 0.28,
          ombreSoleil: [255, 148, 72, 0.9], ombreLune: [236, 214, 196, 0.45]
        },
        matin: {
          haut: [64, 66, 92], milieu: [112, 88, 86], bas: [182, 128, 88],
          halo: [255, 206, 132, 0.38], halo2: [251, 146, 60, 0.2],
          astreHalo: [255, 214, 144, 0.52], voile: [255, 214, 154, 0.14],
          teinteHaut: [120, 110, 130, 0.06], teinteBas: [245, 184, 118, 0.1],
          nav: [48, 42, 54, 0.76], brillance: 1.02, saturation: 1.08, etoiles: 0,
          ombreSoleil: [255, 196, 104, 0.9], ombreLune: [236, 214, 196, 0.15]
        },
        jour: {
          haut: [66, 84, 114], milieu: [108, 102, 104], bas: [176, 132, 92],
          halo: [255, 224, 156, 0.4], halo2: [245, 158, 11, 0.2],
          astreHalo: [255, 228, 162, 0.54], voile: [255, 228, 174, 0.13],
          teinteHaut: [150, 170, 196, 0.05], teinteBas: [248, 198, 132, 0.08],
          nav: [46, 46, 60, 0.74], brillance: 1.06, saturation: 1.08, etoiles: 0,
          ombreSoleil: [255, 212, 120, 0.9], ombreLune: [236, 214, 196, 0.1]
        },
        soiree: {
          haut: [54, 46, 76], milieu: [126, 70, 66], bas: [208, 114, 62],
          halo: [255, 162, 82, 0.42], halo2: [234, 88, 12, 0.2],
          astreHalo: [255, 158, 82, 0.56], voile: [255, 164, 88, 0.18],
          teinteHaut: [68, 46, 74, 0.1], teinteBas: [236, 124, 62, 0.17],
          nav: [44, 30, 44, 0.78], brillance: 0.98, saturation: 1.14, etoiles: 0.1,
          ombreSoleil: [249, 126, 48, 0.92], ombreLune: [236, 214, 196, 0.28]
        },
        crepuscule: {
          haut: [32, 22, 52], milieu: [98, 44, 62], bas: [176, 78, 56],
          halo: [239, 108, 66, 0.38], halo2: [147, 51, 234, 0.16],
          astreHalo: [239, 108, 68, 0.48], voile: [224, 104, 72, 0.17],
          teinteHaut: [36, 20, 52, 0.18], teinteBas: [198, 86, 58, 0.17],
          nav: [32, 20, 38, 0.82], brillance: 0.84, saturation: 1.1, etoiles: 0.55,
          ombreSoleil: [234, 88, 42, 0.88], ombreLune: [236, 214, 196, 0.72]
        }
      }
    }
  };

  /* Création automatique de la couche ciel (étoiles, halo, soleil, lune) et du voile de lumière */
  const creerAstre = (cls, srcs, alt) => {
    const wrap = el("div", `astre ${cls}`);
    const img = document.createElement("img");
    img.alt = alt;
    img.decoding = "async";
    let idx = 0;
    img.addEventListener("error", () => {
      idx += 1;
      if (idx < srcs.length) {
        img.src = srcs[idx];
      } else {
        wrap.classList.add("astre-fallback");
      }
    });
    img.src = srcs[0];
    wrap.append(img);
    return wrap;
  };

  const cielCouche = el("div", "ciel-couche");
  cielCouche.id = "ciel-couche";
  cielCouche.setAttribute("aria-hidden", "true");
  const cielEtoiles = el("div", "ciel-etoiles");
  const cielLueur = el("div", "ciel-lueur");
  const astreSoleil = creerAstre("astre-soleil", ["new piskel.png", "New Piskel.png"], "");
  const astreLune = creerAstre("astre-lune", ["lune.png", "Lune.png"], "");
  cielCouche.append(cielEtoiles, cielLueur, astreSoleil, astreLune);

  const lumiereAmbiante = el("div", "lumiere-ambiante");
  lumiereAmbiante.id = "lumiere-ambiante";
  lumiereAmbiante.setAttribute("aria-hidden", "true");
  document.body.prepend(cielCouche, lumiereAmbiante);

  /* Indicateur discret de l'heure & phase actuelle dans la navbar et dans la barre saisonnière */
  let cycleBadge = $(".cycle-indicateur");
  const saisonBarre = $(".saison-barre");
  if (saisonBarre && !cycleBadge) {
    cycleBadge = el("span", "cycle-indicateur");
    cycleBadge.setAttribute("aria-live", "polite");
    saisonBarre.append(cycleBadge);
  }
  let navCyclePill = $(".nav-cycle-pill");
  const navLinks = $(".nav-links");
  if (navLinks && !navCyclePill) {
    const li = el("li", "nav-cycle-item");
    navCyclePill = el("span", "nav-cycle-pill");
    navCyclePill.setAttribute("aria-live", "polite");
    li.append(navCyclePill);
    navLinks.append(li);
  }

  let heureForcee = null;
  const obtenirHeureDecimale = () => {
    if (typeof heureForcee === "number" && !Number.isNaN(heureForcee)) {
      return ((heureForcee % 24) + 24) % 24;
    }
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  };

  const interpolerPalette = (p1, p2, t) => ({
    haut: lerpArr(p1.haut, p2.haut, t),
    milieu: lerpArr(p1.milieu, p2.milieu, t),
    bas: lerpArr(p1.bas, p2.bas, t),
    halo: lerpArr(p1.halo, p2.halo, t),
    halo2: lerpArr(p1.halo2, p2.halo2, t),
    astreHalo: lerpArr(p1.astreHalo, p2.astreHalo, t),
    voile: lerpArr(p1.voile, p2.voile, t),
    teinteHaut: lerpArr(p1.teinteHaut, p2.teinteHaut, t),
    teinteBas: lerpArr(p1.teinteBas, p2.teinteBas, t),
    nav: lerpArr(p1.nav, p2.nav, t),
    brillance: lerp(p1.brillance, p2.brillance, t),
    saturation: lerp(p1.saturation, p2.saturation, t),
    etoiles: lerp(p1.etoiles, p2.etoiles, t),
    ombreSoleil: lerpArr(p1.ombreSoleil, p2.ombreSoleil, t),
    ombreLune: lerpArr(p1.ombreLune, p2.ombreLune, t)
  });

  const majCycleJourNuit = (saison = saisonCourante) => {
    const cfg = CYCLE_SAISONS[saison] || CYCLE_SAISONS.hiver;
    const { lever, coucher, etapes } = cfg;
    const midi = (lever + coucher) / 2;
    const h = obtenirHeureDecimale();

    /* Jalons horaires continus sur 24h pour cette saison */
    const jalons = [
      { h: 0, p: etapes.nuit },
      { h: Math.max(0.5, lever - 1.4), p: etapes.nuit },
      { h: lever - 0.35, p: etapes.aube },
      { h: lever + 1.15, p: etapes.matin },
      { h: midi, p: etapes.jour },
      { h: coucher - 1.35, p: etapes.soiree },
      { h: coucher + 0.15, p: etapes.crepuscule },
      { h: Math.min(23.5, coucher + 1.35), p: etapes.nuit },
      { h: 24, p: etapes.nuit }
    ];

    let pal = etapes.nuit;
    for (let i = 0; i < jalons.length - 1; i++) {
      const a = jalons[i], b = jalons[i + 1];
      if (h >= a.h && h <= b.h) {
        const span = Math.max(0.0001, b.h - a.h);
        const t = borner((h - a.h) / span, 0, 1);
        /* Courbe douce (smoothstep) pour des transitions naturelles */
        const ts = t * t * (3 - 2 * t);
        pal = interpolerPalette(a.p, b.p, ts);
        break;
      }
    }

    /* Trajectoire du soleil (new piskel.png) */
    const dureeJour = coucher - lever;
    const progSoleil = (h - lever) / dureeJour;
    const soleilVisible = h >= lever - 0.55 && h <= coucher + 0.55;
    let soleilOpacite = 0;
    if (soleilVisible) {
      if (h < lever + 0.2) soleilOpacite = borner((h - (lever - 0.55)) / 0.75, 0, 1);
      else if (h > coucher - 0.2) soleilOpacite = borner((coucher + 0.55 - h) / 0.75, 0, 1);
      else soleilOpacite = 1;
    }
    const pSolClamped = borner(progSoleil, 0, 1);
    const soleilX = 12 + pSolClamped * 76;
    const soleilY = 44 - Math.sin(pSolClamped * Math.PI) * 26;

    /* Trajectoire de la lune (lune.png) */
    const dureeNuit = (24 - coucher) + lever;
    const depuisCoucher = h >= coucher ? h - coucher : (24 - coucher) + h;
    const luneVisible = h >= coucher - 0.35 || h <= lever + 0.35;
    let luneOpacite = 0;
    if (luneVisible) {
      if (h >= coucher - 0.35 && h < coucher + 0.45) {
        luneOpacite = borner((h - (coucher - 0.35)) / 0.8, 0, 1);
      } else if (h > lever - 0.45 && h <= lever + 0.35) {
        luneOpacite = borner((lever + 0.35 - h) / 0.8, 0, 1);
      } else {
        luneOpacite = 1;
      }
    }
    const pLune = borner(depuisCoucher / dureeNuit, 0, 1);
    const luneX = 12 + pLune * 76;
    const luneY = 44 - Math.sin(pLune * Math.PI) * 26;

    /* Position de la source de lumière dominante (soleil le jour, lune la nuit) */
    const estJour = soleilOpacite >= luneOpacite;
    const lumX = estJour ? soleilX : luneX;
    const lumY = estJour ? soleilY : luneY;

    const root = document.documentElement.style;
    root.setProperty("--ciel-haut", rgb(pal.haut));
    root.setProperty("--ciel-milieu", rgb(pal.milieu));
    root.setProperty("--ciel-bas", rgb(pal.bas));
    root.setProperty("--lumiere-x", `${lumX.toFixed(1)}%`);
    root.setProperty("--lumiere-y", `${lumY.toFixed(1)}%`);
    root.setProperty("--lumiere-halo", rgba(pal.halo));
    root.setProperty("--lumiere-halo-2", rgba(pal.halo2));
    root.setProperty("--astre-halo", rgba(pal.astreHalo));
    root.setProperty("--astre-halo-opacite", String(Math.max(soleilOpacite, luneOpacite).toFixed(2)));
    root.setProperty("--voile-lumiere", rgba(pal.voile));
    root.setProperty("--voile-teinte", rgba(pal.teinteHaut));
    root.setProperty("--voile-teinte-bas", rgba(pal.teinteBas));
    root.setProperty("--voile-opacite", "1");
    root.setProperty("--nav-bg", rgba(pal.nav));
    root.setProperty("--etoiles-opacite", pal.etoiles.toFixed(2));
    root.setProperty("--soleil-ombre", rgba(pal.ombreSoleil));
    root.setProperty("--lune-ombre", rgba(pal.ombreLune));
    root.setProperty("--scene-filtre", `brightness(${pal.brillance.toFixed(2)}) saturate(${pal.saturation.toFixed(2)})`);

    astreSoleil.style.left = `${soleilX.toFixed(1)}%`;
    astreSoleil.style.top = `${soleilY.toFixed(1)}%`;
    astreSoleil.style.opacity = soleilOpacite.toFixed(2);

    astreLune.style.left = `${luneX.toFixed(1)}%`;
    astreLune.style.top = `${luneY.toFixed(1)}%`;
    astreLune.style.opacity = luneOpacite.toFixed(2);

    /* Phase lisible + mise à jour des fenêtres de la cabane */
    const estNuitMaintenant = pal.etoiles >= 0.45;
    if (estNuitMaintenant !== estNuitCourante) {
      estNuitCourante = estNuitMaintenant;
      dessinerCabane(saison, estNuitCourante);
    }

    let phase = "🌙 Nuit";
    if (h >= lever - 0.75 && h < lever + 0.65) phase = "🌅 Aube";
    else if (h >= lever + 0.65 && h < coucher - 0.75) phase = "☀️ Jour";
    else if (h >= coucher - 0.75 && h <= coucher + 0.65) phase = "🌇 Crépuscule";

    document.documentElement.dataset.moment = estNuitMaintenant ? "nuit" : "jour";

    const hh = String(Math.floor(h)).padStart(2, "0");
    const mm = String(Math.floor((h % 1) * 60)).padStart(2, "0");
    const labelCycle = `${phase} · ${hh}h${mm}`;
    const titreCycle = `Cycle jour/nuit (${saison}) — Lever ~${Math.floor(lever)}h${String(Math.round((lever % 1) * 60)).padStart(2, "0")}, Coucher ~${Math.floor(coucher)}h${String(Math.round((coucher % 1) * 60)).padStart(2, "0")}`;

    if (cycleBadge) {
      cycleBadge.textContent = labelCycle;
      cycleBadge.title = titreCycle;
    }
    if (navCyclePill) {
      navCyclePill.textContent = labelCycle;
      navCyclePill.title = titreCycle;
    }
  };

  /* Helper pratique dans la console pour prévisualiser n'importe quelle heure (ex: testerHeure(21.5), ou null pour l'heure réelle) */
  window.testerHeure = (heure) => {
    heureForcee = (heure === null || heure === undefined) ? null : Number(heure);
    majCycleJourNuit(saisonCourante);
  };

  /* ===== Rivière creusée dans le sol avec petit pont en bois, poissons et axolotls ===== */
  const mareCv = $("#mare");
  const mareBtn = $("#mare-btn");
  let mareFrame = 0;
  let mareTimer = 0;
  const poissons = [
    { x: 12, y: 17, dir: 1, vitesse: 0.26, corps: "#f97316", nageoire: "#fdba74" },
    { x: 44, y: 20, dir: -1, vitesse: 0.19, corps: "#ef4444", nageoire: "#fca5a5" }
  ];
  const axolotls = [
    { x: 18, y: 23, dir: 1, vitesse: 0.13, corps: "#f9a8d4", ventre: "#fbcfe8", branchies: "#ec4899" },
    { x: 40, y: 26, dir: -1, vitesse: 0.11, corps: "#fde047", ventre: "#fef9c3", branchies: "#f97316" }
  ];
  let saut = null;

  const PALETTES_MARE = {
    hiver: { berge: "#e2f2fc", terre: "#5a3d28", pierre: "#93a7b8", eau1: "#6ec1e8", eau2: "#3b8bc2", eau3: "#215a87", reflet: "#f0fbff", algue: "#2e7d6b" },
    printemps: { berge: "#4ea84b", terre: "#684222", pierre: "#8d9991", eau1: "#42b8e0", eau2: "#2486b5", eau3: "#16597a", reflet: "#cbf4ff", algue: "#3fa34d" },
    ete: { berge: "#5cb83b", terre: "#6f4522", pierre: "#9c9484", eau1: "#38c6ff", eau2: "#0292d6", eau3: "#015d91", reflet: "#e0f8ff", algue: "#2e9e44" },
    automne: { berge: "#c26d27", terre: "#5f391d", pierre: "#8c7b6b", eau1: "#529bba", eau2: "#316e8a", eau3: "#1d465c", reflet: "#d7edf7", algue: "#4f7a44" }
  };

  const dessinerAxolotl = (g, a) => {
    const x = Math.round(a.x);
    const y = Math.round(a.y);
    const d = a.dir;
    /* Corps & queue */
    g.fillStyle = a.corps;
    g.fillRect(x, y, 5, 2);
    g.fillRect(d > 0 ? x - 3 : x + 5, y + 1, 3, 1);
    /* Ventre plus clair */
    g.fillStyle = a.ventre;
    g.fillRect(x + 1, y + 1, 3, 1);
    /* Petites pattes */
    g.fillStyle = a.corps;
    g.fillRect(x + 1, y + 2, 1, 1);
    g.fillRect(x + 3, y + 2, 1, 1);
    /* Branchies (plumes caractéristiques sur la tête) */
    g.fillStyle = a.branchies;
    const gx = d > 0 ? x + 3 : x + 1;
    g.fillRect(gx, y - 1, 1, 1);
    g.fillRect(gx + (d > 0 ? -1 : 1), y - 1, 1, 1);
    g.fillRect(d > 0 ? x + 5 : x - 1, y, 1, 1);
    /* Petit œil noir */
    g.fillStyle = "#111827";
    g.fillRect(d > 0 ? x + 4 : x, y, 1, 1);
  };

  const dessinerMare = (saison) => {
    if (!mareCv) return;
    const g = mareCv.getContext("2d");
    const pal = PALETTES_MARE[saison] || PALETTES_MARE.hiver;
    g.clearRect(0, 0, 64, 32);

    /* ===== Coupe de la rivière creusée dans le sol (y = 14..31) ===== */
    g.fillStyle = pal.terre;
    g.fillRect(2, 14, 60, 17);
    g.fillRect(5, 30, 54, 2);

    /* Eau transparente en 3 strates pour bien voir dedans */
    g.fillStyle = pal.eau3;
    g.fillRect(4, 15, 56, 15);
    g.fillRect(7, 29, 50, 2);
    g.fillStyle = pal.eau2;
    g.fillRect(5, 15, 54, 11);
    g.fillStyle = pal.eau1;
    g.fillRect(6, 15, 52, 5);

    /* Fond de rivière : petits galets et algues qui ondulent */
    const ondule = Math.floor(mareFrame / 8) % 2;
    g.fillStyle = pal.pierre;
    g.fillRect(8, 29, 4, 2);
    g.fillRect(24, 29, 5, 2);
    g.fillRect(47, 29, 4, 2);
    g.fillStyle = pal.algue;
    g.fillRect(14, 27, 1, 3);
    g.fillRect(14 + ondule, 25, 1, 2);
    g.fillRect(51, 26, 1, 4);
    g.fillRect(51 - ondule, 24, 1, 2);

    /* Berges d'herbe / neige à gauche et à droite */
    g.fillStyle = pal.berge;
    g.fillRect(0, 13, 8, 2);
    g.fillRect(56, 13, 8, 2);
    g.fillRect(1, 12, 6, 1);
    g.fillRect(57, 12, 6, 1);

    /* Courant animé + bulles qui montent */
    g.fillStyle = pal.reflet;
    const courant = Math.floor(mareFrame / 4) % 16;
    g.fillRect(7 + courant, 16, 6, 1);
    g.fillRect(28 + ((courant + 7) % 16), 17, 6, 1);
    g.fillRect(16 + ((courant + 11) % 16), 21, 4, 1);
    /* Bulles */
    const bulleY = 27 - (mareFrame % 12);
    g.fillRect(22, bulleY, 1, 1);
    g.fillRect(43, 27 - ((mareFrame + 6) % 12), 1, 1);

    /* Poissons dans la rivière */
    poissons.forEach((p) => {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      g.fillStyle = p.corps;
      g.fillRect(px, py, 3, 2);
      g.fillStyle = p.nageoire;
      g.fillRect(p.dir > 0 ? px - 1 : px + 3, py, 1, 2);
      g.fillStyle = "#111827";
      g.fillRect(p.dir > 0 ? px + 2 : px, py, 1, 1);
    });

    /* Axolotls (rose & doré) dans la rivière */
    axolotls.forEach((a) => dessinerAxolotl(g, a));

    /* ===== Petit pont en bois arqué par-dessus la rivière (y = 5..14) ===== */
    /* Piliers de soutien */
    g.fillStyle = "#5c371c";
    g.fillRect(10, 9, 2, 6);
    g.fillRect(52, 9, 2, 6);
    g.fillRect(24, 7, 2, 5);
    g.fillRect(38, 7, 2, 5);

    /* Rambarde supérieure arquée */
    g.fillStyle = "#a46a3c";
    g.fillRect(9, 8, 8, 1);
    g.fillRect(17, 7, 7, 1);
    g.fillRect(24, 6, 16, 1);
    g.fillRect(40, 7, 7, 1);
    g.fillRect(47, 8, 8, 1);

    /* Tablier / planches du pont */
    g.fillStyle = "#8a5329";
    g.fillRect(7, 12, 10, 2);
    g.fillRect(17, 11, 7, 2);
    g.fillRect(24, 10, 16, 2);
    g.fillRect(40, 11, 7, 2);
    g.fillRect(47, 12, 10, 2);
    /* Détails planches claires */
    g.fillStyle = "#c28550";
    for (let x = 8; x <= 54; x += 4) {
      const py = x < 17 || x > 46 ? 12 : x < 24 || x > 39 ? 11 : 10;
      g.fillRect(x, py, 2, 1);
    }

    /* Saut d'un poisson ou axolotl au-dessus du pont/de l'eau au clic */
    if (saut) {
      const t = saut.t / saut.duree;
      const sx = Math.round(saut.x + saut.dir * t * 14);
      const sy = Math.round(14 - Math.sin(t * Math.PI) * 12);
      g.fillStyle = saut.estAxolotl ? "#f9a8d4" : "#f97316";
      g.fillRect(sx, sy, 4, 2);
      g.fillStyle = saut.estAxolotl ? "#ec4899" : "#fdba74";
      g.fillRect(saut.dir > 0 ? sx - 1 : sx + 4, sy + 1, 1, 1);
      if (t < 0.25 || t > 0.78) {
        g.fillStyle = "#e0f7ff";
        g.fillRect(sx - 1, 14, 1, 1);
        g.fillRect(sx + 4, 13, 1, 1);
        g.fillRect(sx + 1, 14, 1, 1);
      }
    }
  };

  const initMare = () => {
    if (!mareCv) return;
    dessinerMare(saisonCourante);
    if (mareTimer || calme) return;
    let mareVisible = true;
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(([e]) => { mareVisible = e.isIntersecting; }, { threshold: 0.05 });
      io.observe(mareCv);
    }
    mareTimer = setInterval(() => {
      if (document.hidden || !mareVisible) return;
      mareFrame += 1;
      poissons.forEach((p) => {
        p.x += p.dir * p.vitesse;
        if (p.x > 53) { p.x = 53; p.dir = -1; }
        if (p.x < 8) { p.x = 8; p.dir = 1; }
      });
      axolotls.forEach((a) => {
        a.x += a.dir * a.vitesse;
        if (a.x > 50) { a.x = 50; a.dir = -1; }
        if (a.x < 10) { a.x = 10; a.dir = 1; }
      });
      if (saut) {
        saut.t += 1;
        if (saut.t >= saut.duree) saut = null;
      }
      dessinerMare(saisonCourante);
    }, 90);
  };

  if (mareBtn) {
    mareBtn.addEventListener("click", () => {
      if (saut) return;
      saut = {
        x: 18 + Math.random() * 18,
        dir: Math.random() < 0.5 ? 1 : -1,
        t: 0,
        duree: 14,
        estAxolotl: Math.random() < 0.5
      };
      dessinerMare(saisonCourante);
    });
  }

  /* ===== Décorations d'événements culturels par saison & langue (normal vs fête) ===== */
  const SEASON_LABELS = {
    fr: {
      normal: { hiver: "❄️ Hiver", printemps: "🌸 Printemps", ete: "☀️ Été", automne: "🍂 Automne" },
      event:  { hiver: "❄️ Hiver (Noël)", printemps: "🌸 Printemps (Pâques)", ete: "☀️ Été (Fête d'été)", automne: "🍂 Automne (Halloween)" },
      toggle: "🎉 Déco fête"
    },
    en: {
      normal: { hiver: "❄️ Winter", printemps: "🌸 Spring", ete: "☀️ Summer", automne: "🍂 Autumn" },
      event:  { hiver: "❄️ Winter (Christmas)", printemps: "🌸 Spring (Easter)", ete: "☀️ Summer (4th of July)", automne: "🍂 Autumn (Halloween)" },
      toggle: "🎉 Holiday deco"
    },
    es: {
      normal: { hiver: "❄️ Invierno", printemps: "🌸 Primavera", ete: "☀️ Verano", automne: "🍂 Otoño" },
      event:  { hiver: "❄️ Invierno (Navidad)", printemps: "🌸 Primavera (Semana Santa)", ete: "☀️ Verano (San Juan)", automne: "🍂 Otoño (Día de Muertos)" },
      toggle: "🎉 Deco fiesta"
    },
    de: {
      normal: { hiver: "❄️ Winter", printemps: "🌸 Frühling", ete: "☀️ Sommer", automne: "🍂 Herbst" },
      event:  { hiver: "❄️ Winter (Weihnachten)", printemps: "🌸 Frühling (Ostern)", ete: "☀️ Sommer (Sommerfest)", automne: "🍂 Herbst (Oktoberfest)" },
      toggle: "🎉 Fest-Deko"
    },
    it: {
      normal: { hiver: "❄️ Inverno", printemps: "🌸 Primavera", ete: "☀️ Estate", automne: "🍂 Autunno" },
      event:  { hiver: "❄️ Inverno (Natale)", printemps: "🌸 Primavera (Pasqua)", ete: "☀️ Estate (Ferragosto)", automne: "🍂 Autunno (Festa d'Autunno)" },
      toggle: "🎉 Deco festa"
    },
    pt: {
      normal: { hiver: "❄️ Inverno", printemps: "🌸 Primavera", ete: "☀️ Verão", automne: "🍂 Outono" },
      event:  { hiver: "❄️ Inverno (Natal)", printemps: "🌸 Primavera (Páscoa)", ete: "☀️ Verão (São João)", automne: "🍂 Outono (São Martinho)" },
      toggle: "🎉 Deco festa"
    },
    ja: {
      normal: { hiver: "❄️ 冬", printemps: "🌸 春", ete: "☀️ 夏", automne: "🍂 秋" },
      event:  { hiver: "❄️ 冬（お正月）", printemps: "🌸 春（花見）", ete: "☀️ 夏（夏祭り）", automne: "🍂 秋（月見）" },
      toggle: "🎉 イベント装飾"
    },
    zh: {
      normal: { hiver: "❄️ 冬季", printemps: "🌸 春季", ete: "☀️ 夏季", automne: "🍂 秋季" },
      event:  { hiver: "❄️ 冬季（春节）", printemps: "🌸 春季（清明节）", ete: "☀️ 夏季（端午节）", automne: "🍂 秋季（中秋节）" },
      toggle: "🎉 节日装饰"
    }
  };

  let eventDecoOn = true;
  try {
    const savedEv = localStorage.getItem("saison-event-deco");
    if (savedEv === "0") eventDecoOn = false;
  } catch {}

  const getLangCode = () => {
    const l = (document.documentElement.lang || "fr").toLowerCase().split("-")[0];
    return SEASON_LABELS[l] ? l : "fr";
  };

  const sceneEl = $(".scene");
  let eventCv = null;
  if (sceneEl) {
    eventCv = document.createElement("canvas");
    eventCv.id = "event-deco";
    eventCv.className = "event-deco-canvas";
    eventCv.width = 240;
    eventCv.height = 68;
    eventCv.setAttribute("aria-hidden", "true");
    sceneEl.appendChild(eventCv);
  }

  let eventToggleBtn = null;
  const barreEvent = $(".saison-barre");
  if (barreEvent) {
    eventToggleBtn = document.createElement("button");
    eventToggleBtn.type = "button";
    eventToggleBtn.id = "event-toggle-btn";
    eventToggleBtn.className = "saison-btn event-toggle-btn";
    eventToggleBtn.addEventListener("click", () => {
      eventDecoOn = !eventDecoOn;
      try { localStorage.setItem("saison-event-deco", eventDecoOn ? "1" : "0"); } catch {}
      majLabelsSaisons();
      dessinerEventDeco(saisonCourante);
    });
    barreEvent.appendChild(eventToggleBtn);
  }

  let eventFrame = 0;
  let eventTimer = 0;

  const dessinerEventDeco = (saison) => {
    if (!eventCv) return;
    const g = eventCv.getContext("2d");
    g.clearRect(0, 0, 240, 68);
    if (!eventDecoOn) return;

    const lang = getLangCode();

    /* Calcule les points d'attache réels sur les arbres et le toit de la cabane (s'adapte à toute largeur d'écran) */
    const getSpans = () => {
      const cr = eventCv.getBoundingClientRect();
      const arbreG = $("#arbre");
      const cabaneEl = $("#cabane");
      const arbreD = document.querySelector('.arbres-droite canvas[data-arbre="5"]') || document.querySelector(".arbres-droite canvas");
      if (!cr.width || !cr.height || !arbreG || !cabaneEl || !arbreD) {
        return [
          { x1: 36, y1: 30, x2: 118, y2: 26, sag: 8 },
          { x1: 136, y1: 26, x2: 218, y2: 30, sag: 8 }
        ];
      }
      const toX = (px) => Math.max(2, Math.min(237, Math.round(((px - cr.left) / cr.width) * 240)));
      const toY = (py) => Math.max(4, Math.min(60, Math.round(((py - cr.top) / cr.height) * 68)));
      const rG = arbreG.getBoundingClientRect();
      const rC = cabaneEl.getBoundingClientRect();
      const rD = arbreD.getBoundingClientRect();
      const estSapin = saison === "hiver";
      const yArbreRatio = estSapin ? 0.52 : 0.36;
      return [
        {
          x1: toX(rG.left + rG.width * 0.50),
          y1: toY(rG.top + rG.height * yArbreRatio),
          x2: toX(rC.left + rC.width * 0.22),
          y2: toY(rC.top + rC.height * 0.22),
          sag: 4
        },
        {
          x1: toX(rC.left + rC.width * 0.78),
          y1: toY(rC.top + rC.height * 0.22),
          x2: toX(rD.left + rD.width * 0.50),
          y2: toY(rD.top + rD.height * yArbreRatio),
          sag: 4
        }
      ];
    };
    const spans = getSpans();

    const ySurFil = (span, x) => {
      const t = (x - span.x1) / (span.x2 - span.x1);
      const base = span.y1 + (span.y2 - span.y1) * t;
      return Math.round(base + Math.sin(t * Math.PI) * span.sag);
    };

    const tracerFils = () => {
      g.fillStyle = "rgba(38, 26, 16, 0.85)";
      spans.forEach((sp) => {
        for (let x = sp.x1; x <= sp.x2; x += 1) {
          g.fillRect(x, ySurFil(sp, x), 1, 1);
        }
      });
    };

    const guirlande = (couleurs) => {
      tracerFils();
      let idx = 0;
      spans.forEach((sp) => {
        for (let x = sp.x1 + 8; x <= sp.x2 - 8; x += 10) {
          const y = ySurFil(sp, x);
          g.fillStyle = couleurs[idx % couleurs.length];
          /* Petit fanion triangulaire suspendu au fil */
          g.fillRect(x - 1, y + 1, 3, 2);
          g.fillRect(x, y + 3, 1, 2);
          idx += 1;
        }
      });
    };

    const lanternesSurFil = (corps, bord) => {
      tracerFils();
      spans.forEach((sp) => {
        for (let x = sp.x1 + 14; x <= sp.x2 - 14; x += 22) {
          const y = ySurFil(sp, x);
          /* Ficelle attachée au fil */
          g.fillStyle = bord;
          g.fillRect(x, y + 1, 1, 2);
          g.fillRect(x - 1, y + 3, 3, 1);
          /* Corps de la lanterne */
          g.fillStyle = corps;
          g.fillRect(x - 2, y + 4, 5, 5);
          /* Pompon en bas */
          g.fillStyle = bord;
          g.fillRect(x - 1, y + 9, 3, 1);
          g.fillRect(x, y + 10, 1, 2);
        }
      });
    };

    /* 2 petits oiseaux porteurs de mini-lanternes qui volent dans le ciel */
    const dessinerOiseauPorteur = (x, y, dir, colLanterne, colOr) => {
      const bx = Math.round(x);
      const by = Math.round(y);
      const aileHaute = Math.floor(eventFrame / 4) % 2 === 0;
      /* Corps de l'oiseau */
      g.fillStyle = "#f8fafc";
      g.fillRect(bx, by, 4, 2);
      g.fillStyle = "#cbd5e1";
      g.fillRect(dir > 0 ? bx - 1 : bx + 4, by + 1, 1, 1);
      /* Aile qui bat */
      g.fillStyle = "#e2e8f0";
      g.fillRect(bx + 1, aileHaute ? by - 2 : by + 2, 2, 2);
      /* Bec */
      g.fillStyle = "#f59e0b";
      const becX = dir > 0 ? bx + 4 : bx - 1;
      g.fillRect(becX, by, 1, 1);
      /* Ficelle + mini-lanterne tenue dans le bec */
      g.fillStyle = colOr;
      g.fillRect(becX, by + 1, 1, 3);
      g.fillStyle = colLanterne;
      g.fillRect(becX - 1, by + 4, 3, 4);
      g.fillStyle = colOr;
      g.fillRect(becX, by + 8, 1, 1);
    };

    const bx1 = ((eventFrame * 0.7) % 260) - 10;
    const bx2 = 250 - ((eventFrame * 0.55 + 90) % 260);
    const by1 = 10 + Math.round(Math.sin(eventFrame * 0.14) * 2);
    const by2 = 14 + Math.round(Math.cos(eventFrame * 0.12) * 2);

    if (saison === "hiver") {
      if (lang === "ja") {
        /* Japon : Shōgatsu — Lanternes accrochées aux arbres/cabane + Kadomatsu au sol + oiseaux */
        lanternesSurFil("#ef4444", "#fde047");
        dessinerOiseauPorteur(bx1, by1, 1, "#ef4444", "#fde047");
        dessinerOiseauPorteur(bx2, by2, -1, "#ffffff", "#ef4444");
        [98, 140].forEach((x) => {
          g.fillStyle = "#a16207"; g.fillRect(x, 60, 6, 8);
          g.fillStyle = "#22c55e"; g.fillRect(x + 1, 52, 2, 8); g.fillRect(x + 3, 54, 2, 6);
          g.fillStyle = "#86efac"; g.fillRect(x + 1, 52, 2, 1); g.fillRect(x + 3, 54, 2, 1);
        });
      } else if (lang === "zh") {
        /* Chine : Nouvel An chinois (春节) — Lanternes rouges attachées aux fils + oiseaux porteurs */
        lanternesSurFil("#dc2626", "#facc15");
        dessinerOiseauPorteur(bx1, by1, 1, "#dc2626", "#facc15");
        dessinerOiseauPorteur(bx2, by2, -1, "#dc2626", "#facc15");
      } else {
        /* Noël / Christmas / Navidad / Weihnachten / Natale / Natal */
        guirlande(["#ef4444", "#22c55e", "#facc15", "#38bdf8"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#facc15", "#ef4444");
        [[92, "#ef4444", "#facc15"], [144, "#3b82f6", "#ffffff"], [152, "#22c55e", "#ef4444"]].forEach(([x, box, rib]) => {
          g.fillStyle = box; g.fillRect(x, 62, 6, 6);
          g.fillStyle = rib; g.fillRect(x + 2, 62, 2, 6); g.fillRect(x, 64, 6, 2);
          g.fillRect(x + 1, 61, 4, 1);
        });
      }
    } else if (saison === "printemps") {
      if (lang === "ja") {
        lanternesSurFil("#f472b6", "#fff1f2");
        dessinerOiseauPorteur(bx1, by1, 1, "#f472b6", "#fff1f2");
        dessinerOiseauPorteur(bx2, by2, -1, "#fbcfe8", "#f472b6");
      } else if (lang === "zh") {
        guirlande(["#4ade80", "#f9a8d4", "#fde047"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#4ade80", "#fde047");
      } else {
        guirlande(["#f472b6", "#38bdf8", "#fde047", "#4ade80"]);
        [[56, "#f472b6", "#fde047"], [104, "#38bdf8", "#ffffff"], [148, "#a78bfa", "#fde047"], [192, "#4ade80", "#f472b6"]].forEach(([x, c1, c2]) => {
          g.fillStyle = c1; g.fillRect(x, 63, 4, 5); g.fillRect(x + 1, 62, 2, 1);
          g.fillStyle = c2; g.fillRect(x, 65, 4, 1);
        });
      }
    } else if (saison === "ete") {
      if (lang === "ja") {
        lanternesSurFil("#ef4444", "#ffffff");
        dessinerOiseauPorteur(bx1, by1, 1, "#ef4444", "#ffffff");
        dessinerOiseauPorteur(bx2, by2, -1, "#fde047", "#ef4444");
      } else if (lang === "zh") {
        guirlande(["#ef4444", "#22c55e", "#facc15", "#3b82f6"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#ef4444", "#facc15");
      } else {
        guirlande(["#facc15", "#fb923c", "#f472b6", "#38bdf8"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#facc15", "#fb923c");
      }
    } else if (saison === "automne") {
      if (lang === "de") {
        guirlande(["#2563eb", "#ffffff"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#2563eb", "#ffffff");
      } else if (lang === "es") {
        guirlande(["#f97316", "#ec4899", "#a855f7", "#22c55e", "#facc15"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#f97316", "#facc15");
      } else if (lang === "ja") {
        lanternesSurFil("#f59e0b", "#fef3c7");
        dessinerOiseauPorteur(bx1, by1, 1, "#f59e0b", "#fef3c7");
        g.fillStyle = "#92400e"; g.fillRect(114, 65, 8, 3);
        g.fillStyle = "#ffffff"; g.fillRect(115, 63, 6, 2); g.fillRect(116, 61, 4, 2); g.fillRect(117, 60, 2, 1);
      } else if (lang === "zh") {
        lanternesSurFil("#f59e0b", "#dc2626");
        dessinerOiseauPorteur(bx1, by1, 1, "#f59e0b", "#dc2626");
        dessinerOiseauPorteur(bx2, by2, -1, "#fde047", "#dc2626");
      } else if (lang === "fr" || lang === "en") {
        guirlande(["#f97316", "#9333ea"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#f97316", "#fde047");
        [96, 148, 198].forEach((x) => {
          g.fillStyle = "#16a34a"; g.fillRect(x + 2, 61, 2, 2);
          g.fillStyle = "#f97316"; g.fillRect(x, 63, 6, 5);
          g.fillStyle = "#fde047"; g.fillRect(x + 1, 64, 1, 1); g.fillRect(x + 4, 64, 1, 1); g.fillRect(x + 1, 66, 4, 1);
        });
      } else {
        guirlande(["#f59e0b", "#ea580c", "#fde047"]);
        dessinerOiseauPorteur(bx1, by1, 1, "#f59e0b", "#fde047");
      }
    }
  };

  if (eventCv && !calme) {
    let eventVisible = true;
    if ("IntersectionObserver" in window) {
      const ioEv = new IntersectionObserver(([e]) => { eventVisible = e.isIntersecting; }, { threshold: 0.05 });
      ioEv.observe(eventCv);
    }
    eventTimer = setInterval(() => {
      if (document.hidden || !eventVisible || !eventDecoOn) return;
      eventFrame += 1;
      dessinerEventDeco(saisonCourante);
    }, 110);
  }

  /* ===== Gestion des saisons ===== */
  const SAISONS = ["hiver", "printemps", "ete", "automne"];
  const saisonBtns = document.querySelectorAll(".saison-btn[data-saison]");
  const majLabelsSaisons = () => {
    const lang = getLangCode();
    const pack = SEASON_LABELS[lang] || SEASON_LABELS.fr;
    const map = eventDecoOn ? pack.event : pack.normal;
    saisonBtns.forEach((b) => {
      const s = b.dataset.saison;
      if (map[s] && b.textContent !== map[s]) b.textContent = map[s];
    });
    if (eventToggleBtn) {
      if (eventToggleBtn.textContent !== pack.toggle) eventToggleBtn.textContent = pack.toggle;
      eventToggleBtn.classList.toggle("active", eventDecoOn);
      eventToggleBtn.setAttribute("aria-pressed", String(eventDecoOn));
    }
  };
  /* ===== Sélecteur de Météo (Beau temps, Nuages, Pluie, Orage, Vent, Brume) ===== */
  const METEOS = ["clair", "nuages", "pluie", "orage", "vent", "brume"];
  const METEO_LABELS = {
    fr: { label: "Météo :", clair: "☀️ Beau temps", nuages: "☁️ Nuages", pluie: "🌧️ Pluie", orage: "⛈️ Orage", vent: "💨 Vent", brume: "🌫️ Brume" },
    en: { label: "Weather:", clair: "☀️ Clear", nuages: "☁️ Clouds", pluie: "🌧️ Rain", orage: "⛈️ Storm", vent: "💨 Wind", brume: "🌫️ Fog" },
    es: { label: "Clima:", clair: "☀️ Despejado", nuages: "☁️ Nubes", pluie: "🌧️ Lluvia", orage: "⛈️ Tormenta", vent: "💨 Viento", brume: "🌫️ Niebla" },
    de: { label: "Wetter:", clair: "☀️ Klar", nuages: "☁️ Wolken", pluie: "🌧️ Regen", orage: "⛈️ Gewitter", vent: "💨 Wind", brume: "🌫️ Nebel" },
    it: { label: "Meteo:", clair: "☀️ Sereno", nuages: "☁️ Nuvole", pluie: "🌧️ Pioggia", orage: "⛈️ Temporale", vent: "💨 Vento", brume: "🌫️ Nebbia" },
    pt: { label: "Clima:", clair: "☀️ Limpo", nuages: "☁️ Nuvens", pluie: "🌧️ Chuva", orage: "⛈️ Tempestade", vent: "💨 Vento", brume: "🌫️ Névoa" },
    ja: { label: "天気：", clair: "☀️ 晴れ", nuages: "☁️ くもり", pluie: "🌧️ 雨", orage: "⛈️ 雷雨", vent: "💨 風", brume: "🌫️ 霧" },
    zh: { label: "天气：", clair: "☀️ 晴天", nuages: "☁️ 多云", pluie: "🌧️ 下雨", orage: "⛈️ 雷暴", vent: "💨 大风", brume: "🌫️ 薄雾" }
  };

  try {
    const savedM = localStorage.getItem("meteo-theme");
    if (savedM && METEOS.includes(savedM)) meteoCourante = savedM;
  } catch {}

  let meteoLabelEl = null;
  const meteoBtns = [];
  if (barreEvent && barreEvent.parentElement) {
    const meteoBarre = document.createElement("div");
    meteoBarre.className = "saison-barre meteo-barre";
    meteoBarre.setAttribute("role", "group");
    meteoBarre.setAttribute("aria-label", "Choisir la météo du site");
    meteoLabelEl = document.createElement("span");
    meteoLabelEl.className = "saison-label";
    meteoBarre.appendChild(meteoLabelEl);

    METEOS.forEach((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "saison-btn meteo-btn";
      btn.dataset.meteo = m;
      btn.addEventListener("click", () => appliquerMeteo(m));
      meteoBarre.appendChild(btn);
      meteoBtns.push(btn);
    });
    barreEvent.insertAdjacentElement("afterend", meteoBarre);
  }

  const majLabelsMeteo = () => {
    const lang = getLangCode();
    const pack = METEO_LABELS[lang] || METEO_LABELS.fr;
    if (meteoLabelEl && meteoLabelEl.textContent !== pack.label) meteoLabelEl.textContent = pack.label;
    meteoBtns.forEach((b) => {
      const m = b.dataset.meteo;
      if (pack[m] && b.textContent !== pack[m]) b.textContent = pack[m];
      const actif = m === meteoCourante;
      b.classList.toggle("active", actif);
      b.setAttribute("aria-pressed", String(actif));
    });
  };

  const appliquerMeteo = (m) => {
    const valide = METEOS.includes(m) ? m : "clair";
    meteoCourante = valide;
    document.documentElement.dataset.meteo = valide;
    try { localStorage.setItem("meteo-theme", valide); } catch {}
    majLabelsMeteo();
    majParticules(saisonCourante);
    dessinerCabane(saisonCourante, estNuitCourante);
  };

  document.addEventListener("lang:change", () => {
    majLabelsSaisons();
    majLabelsMeteo();
    dessinerEventDeco(saisonCourante);
  });

  const appliquerSaison = (s) => {
    const valide = SAISONS.includes(s) ? s : "hiver";
    document.documentElement.dataset.saison = valide;
    document.documentElement.dataset.meteo = meteoCourante;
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
    majLabelsSaisons();
    majLabelsMeteo();
    dessinerSol(valide); dessinerArbres(valide); dessinerMare(valide); dessinerEventDeco(valide); majParticules(valide); majCycleJourNuit(valide); dessinerCabane(valide, estNuitCourante);
  };
  saisonBtns.forEach((b) => b.addEventListener("click", () => appliquerSaison(b.dataset.saison)));
  let saisonInit = "hiver";
  try { saisonInit = localStorage.getItem("saison-theme") || "hiver"; } catch {}
  /* Applique tout de suite la lumière de l'heure actuelle pour éviter un flash */
  majCycleJourNuit(saisonInit);
  setInterval(() => { if (!document.hidden) majCycleJourNuit(saisonCourante); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) majCycleJourNuit(saisonCourante); });
  /* Déferre les animations non critiques hors écran pour accélérer le chargement initial */
  const demarrerVisuels = () => {
    appliquerSaison(saisonInit);
    initAnimaux();
    initMare();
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
