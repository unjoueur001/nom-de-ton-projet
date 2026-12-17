(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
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

  let graine = 7;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;

  const tuile = (l, h, dessin) => {
    const c = document.createElement("canvas");
    c.width = l; c.height = h;
    dessin(c.getContext("2d"));
    return c.toDataURL();
  };

  const dessinerSol = (saison) => {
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
    sol.style.setProperty("--herbe", `url(${herbe})`);
    sol.style.setProperty("--terre", `url(${terre})`);
  };

  const arbre = $("#arbre");
  const dessinerArbre = (saison) => {
    if (!arbre) return;
    graine = 19;
    const g = arbre.getContext("2d");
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
      R("#ffd166", 7, 0, 2, 2); R("#fff3b0", 7, 0, 1, 1);
      R("#ffd166", 6, 1, 1, 1); R("#ffd166", 9, 1, 1, 1);
      [[6, 8, "#e63946"], [9, 10, "#ffd166"], [5, 13, "#4cc9f0"], [10, 14, "#e63946"], [7, 16, "#ffd166"]].forEach(([x, y, c]) => R(c, x, y));
      return;
    }

    R("#6b4423", 6, 14, 4, 10); R("#8a5a2e", 6, 14, 1, 10); R("#4a2d14", 9, 14, 1, 10);
    R("#6b4423", 5, 23); R("#4a2d14", 10, 23);
    const pal = saison === "automne" ? ["#f4a261", "#e76f51", "#d65a31", "#9e3b1b"] : ["#7fd45a", "#4fb043", "#3a8f37", "#2a6e2c"];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = (x - 7.5) / 8, dy = (y - 7.5) / 8;
      if (dx * dx + dy * dy > 1) continue;
      const l = (dx + dy) * 0.5 + (alea() - 0.5) * 0.5;
      R(l < -0.35 ? pal[0] : l < 0.1 ? pal[1] : l < 0.45 ? pal[2] : pal[3], x, y);
    }
    if (saison === "printemps") [[4, 5], [10, 8], [6, 11], [9, 4]].forEach(([x, y]) => R("#ffb3c6", x, y));
    else if (saison === "ete") [[4, 6], [10, 9], [7, 11]].forEach(([x, y]) => R("#e63946", x, y));
  };

  const cabane = $("#cabane");
  const dessinerCabane = (saison) => {
    if (!cabane) return;
    const g = cabane.getContext("2d");
    g.clearRect(0, 0, 24, 22);
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const estHiver = saison === "hiver";
    R("#7c3f2c", 16, 2, 3, 9); R("#5c2d1e", 18, 2, 1, 9);
    if (estHiver) R("#ffffff", 16, 2, 3, 1);
    for (let y = 0; y < 7; y++) {
      const x0 = 11 - y, w = 2 + y * 2;
      R(estHiver && y < 2 ? "#ffffff" : "#8b3a2b", Math.max(1, x0), 4 + y, Math.min(22, w), 1);
    }
    if (estHiver) R("#e8f6ff", 2, 10, 20, 1);
    R("#9c6644", 4, 11, 16, 11); R("#7f5539", 4, 11, 2, 11); R("#7f5539", 18, 11, 2, 11);
    R("#3b1d0a", 10, 15, 4, 7); R("#582f0e", 11, 16, 2, 6);
    R("#3b1d0a", 6, 14, 3, 3); R(estHiver ? "#ffd166" : "#a7f3d0", 7, 15, 1, 1);
  };
  $("#cabane-btn")?.addEventListener("click", () => {
    chat("chat:aller", { cible: $("#cabane-zone"), texte: "Bien au chaud dans ma cabane !", coeur: true });
  });
  $("#troll-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    chat("chat:dire", { texte: "Je t'avais dit de ne pas cliquer !", coeur: false });
  });

  const GALERIE_SAISONS = {
    hiver: { src: "hiver.jpg", alt: "Biome polaire enneigé avec ours polaires et soleil bas dans Minecraft" },
    printemps: { src: "2026-12-08_18.38.32.webp", alt: "Plaines verdoyantes baignées par les rayons du matin" },
    ete: { src: "2026-12-08_18.05.18.webp", alt: "Coucher de soleil doré dans les nuages" },
    automne: { src: "2026-12-08_18.38.12.webp", alt: "Lumière dorée filtrant à travers la forêt" }
  };
  const galerieImg = $("#galerie-apercu");
  const neigeCv = $("#neige");
  let flocons = [], neigeRaf = null;
  const majParticules = (saison) => {
    if (!neigeCv) return;
    if (neigeRaf) { cancelAnimationFrame(neigeRaf); neigeRaf = null; }
    const ctx = neigeCv.getContext("2d");
    if (calme) { ctx.clearRect(0, 0, neigeCv.width, neigeCv.height); return; }
    const redim = () => { neigeCv.width = innerWidth; neigeCv.height = innerHeight; };
    redim();
    const count = Math.round((saison === "hiver" ? 95 : 40) * (innerWidth <= 820 ? 0.4 : 1));
    flocons = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      r: saison === "hiver" ? 1.4 + Math.random() * 2.8 : 2 + Math.random() * 2.5,
      vy: saison === "ete" ? -0.3 - Math.random() * 0.5 : 0.6 + Math.random() * 1.3,
      vx: (Math.random() - 0.5) * 0.7, a: 0.45 + Math.random() * 0.5
    }));
    const couleur = (f) => saison === "hiver" ? `rgba(255,255,255,${f.a})` : saison === "printemps" ? `rgba(255,183,197,${f.a})` : saison === "ete" ? `rgba(253,224,71,${f.a * 0.85})` : `rgba(244,140,6,${f.a})`;
    const boucle = () => {
      if (neigeCv.width !== innerWidth || neigeCv.height !== innerHeight) redim();
      ctx.clearRect(0, 0, neigeCv.width, neigeCv.height);
      for (const f of flocons) {
        f.y += f.vy; f.x += f.vx + Math.sin(f.y * 0.02) * 0.4;
        if (f.y > neigeCv.height + 6) { f.y = -6; f.x = Math.random() * neigeCv.width; }
        if (f.y < -6) { f.y = neigeCv.height + 6; f.x = Math.random() * neigeCv.width; }
        if (f.x > neigeCv.width + 6) f.x = -6;
        if (f.x < -6) f.x = neigeCv.width + 6;
        ctx.fillStyle = couleur(f); ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      neigeRaf = requestAnimationFrame(boucle);
    };
    boucle();
  };

  const SAISONS = ["hiver", "printemps", "ete", "automne"];
  const saisonBtns = document.querySelectorAll(".saison-btn");
  const appliquerSaison = (s) => {
    const valide = SAISONS.includes(s) ? s : "hiver";
    document.documentElement.dataset.saison = valide;
    try { localStorage.setItem("saison-theme", valide); } catch {}
    saisonBtns.forEach((b) => b.classList.toggle("active", b.dataset.saison === valide));
    if (galerieImg && GALERIE_SAISONS[valide]) {
      galerieImg.src = GALERIE_SAISONS[valide].src;
      galerieImg.alt = GALERIE_SAISONS[valide].alt;
    }
    dessinerSol(valide); dessinerArbre(valide); dessinerCabane(valide); majParticules(valide);
  };
  saisonBtns.forEach((b) => b.addEventListener("click", () => appliquerSaison(b.dataset.saison)));
  let saisonInit = "hiver";
  try { saisonInit = localStorage.getItem("saison-theme") || "hiver"; } catch {}
  appliquerSaison(saisonInit);

  const odo = $("#odometre");
  if (odo) {
    let total = 1;
    try {
      total = parseInt(localStorage.getItem("visites") || "0", 10) || 0;
      if (!sessionStorage.getItem("visite-comptee")) {
        total += 1; localStorage.setItem("visites", String(total)); sessionStorage.setItem("visite-comptee", "1");
      }
    } catch { total = 1; }
    total = Math.max(0, Math.min(total, 999999));
    const rouleaux = [...String(total).padStart(6, "0")].map((d) => {
      const c = el("span", "chiffre"), r = el("span", "roule");
      r.dataset.d = d;
      for (let n = 0; n < 10; n++) r.append(el("span", null, String(n)));
      c.append(r); odo.append(c); return r;
    });
    const rouler = () => rouleaux.forEach((r, k) => { r.style.transitionDelay = `${k * 120}ms`; r.style.setProperty("--d", r.dataset.d); });
    if (calme || !("IntersectionObserver" in window)) rouler();
    else new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); setTimeout(rouler, 300); } }).observe(odo);
  }

  const dlg = $("#courrier"), btn = $("#boite"), bcv = $("#boite-cv");
  if (!dlg || !btn || !bcv) return;
  const g = bcv.getContext("2d");
  const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  R("#6b4423", 7, 10, 3, 10); R("#4a2d14", 9, 10, 1, 10); R("#8a5a2e", 7, 10, 1, 10);
  R("#2a5ca3", 2, 4, 11, 6); R("#3d7fd1", 2, 4, 11, 5); R("#6aa3ee", 3, 3, 9, 1); R("#6aa3ee", 2, 4, 1, 3);
  R("#1d3f73", 10, 5, 1, 4); R("#e8e8e8", 9, 6); R("#1d3f73", 4, 6, 3, 1);
  R("#c9c9c9", 14, 1, 1, 6); R("#e63946", 12, 1, 2, 3);

  const storageKey = "portfolio-lettres-v7";
  const form = $("#lettre-form");
  const nom = $("#lettre-nom");
  const message = $("#lettre-message");
  const site = $("#lettre-site");
  const statut = $("#lettre-statut");
  const liste = $("#lettre-liste");
  const toutSupprimer = $("#lettre-tout-supprimer");

  const lireLettres = () => {
    try {
      const valeur = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return Array.isArray(valeur) ? valeur : [];
    } catch {
      return [];
    }
  };
  const sauvegarder = (lettres) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(lettres));
      return true;
    } catch {
      return false;
    }
  };
  const afficherLettres = () => {
    if (!liste) return;
    liste.replaceChildren();
    const lettres = lireLettres();
    if (!lettres.length) {
      liste.append(el("li", "l-vide", "Aucune lettre enregistrée."));
      if (toutSupprimer) toutSupprimer.hidden = true;
      return;
    }
    if (toutSupprimer) toutSupprimer.hidden = false;
    lettres.forEach((lettre) => {
      const item = el("li");
      item.append(el("p", "l-texte", lettre.message));
      item.append(el("span", "l-meta", `${lettre.nom || "Anonyme"} · ${lettre.date || ""}`));
      const sup = el("button", "l-sup", "Supprimer");
      sup.type = "button";
      sup.addEventListener("click", () => {
        const restantes = lireLettres().filter((entry) => entry.id !== lettre.id);
        sauvegarder(restantes);
        afficherLettres();
      });
      item.append(sup);
      liste.append(item);
    });
  };

  btn.addEventListener("click", () => {
    chat("chat:aller", { cible: $("#boite-zone"), texte: "Un conseil à partager sur GitHub ?" });
    btn.classList.remove("secoue");
    void btn.offsetWidth;
    btn.classList.add("secoue");
    setTimeout(() => dlg.showModal(), calme ? 0 : 450);
  });
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (site?.value) return;
    const texte = message?.value.trim();
    if (!texte) {
      if (statut) {
        statut.textContent = "Écris un message avant d'envoyer.";
        statut.dataset.error = "true";
      }
      return;
    }
    const lettres = lireLettres();
    lettres.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      nom: nom?.value.trim() || "Anonyme",
      message: texte,
      date: new Date().toLocaleString("fr-FR")
    });
    if (!sauvegarder(lettres)) {
      if (statut) {
        statut.textContent = "Impossible d'enregistrer la lettre sur cet appareil.";
        statut.dataset.error = "true";
      }
      return;
    }
    if (statut) {
      statut.textContent = "Lettre enregistrée.";
      statut.dataset.error = "false";
    }
    form.reset();
    afficherLettres();
  });
  toutSupprimer?.addEventListener("click", () => {
    sauvegarder([]);
    afficherLettres();
  });
  $("#lettre-fermer").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => btn.classList.remove("secoue"));
  afficherLettres();
})();
