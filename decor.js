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

  /* Demande au navigateur de ne pas effacer ces données tout seul */
  try { navigator.storage?.persist?.()?.catch(() => {}); } catch { /* sans importance */ }

  /* Pseudo-hasard fixe : le décor est toujours le même */
  let graine = 7;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;

  /* ===== 1. Sol : tuiles d'herbe et de terre en pixel art ===== */
  const tuile = (l, h, dessin) => {
    const c = document.createElement("canvas");
    c.width = l; c.height = h;
    dessin(c.getContext("2d"));
    return c.toDataURL();
  };
  const herbe = tuile(16, 8, (g) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
      if (y === 0 && alea() < 0.35) continue; /* brins d'herbe irréguliers */
      let c;
      if (y < 3) c = alea() < 0.35 ? "#3f9b3a" : "#58b947";
      else if (y === 3) c = alea() < 0.5 ? "#58b947" : "#7a4b24";
      else c = alea() < 0.3 ? "#6b3f1d" : "#7a4b24";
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

  /* ===== 2. Arbre (feuillage ombré : clair en haut à gauche, sombre en bas à droite) ===== */
  const arbre = $("#arbre");
  if (arbre) {
    const g = arbre.getContext("2d");
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    R("#6b4423", 6, 14, 4, 10); R("#8a5a2e", 6, 14, 1, 10); R("#4a2d14", 9, 14, 1, 10);
    R("#6b4423", 5, 23); R("#4a2d14", 10, 23);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = (x - 7.5) / 8, dy = (y - 7.5) / 8;
      if (dx * dx + dy * dy > 1) continue;
      const l = (dx + dy) * 0.5 + (alea() - 0.5) * 0.5;
      R(l < -0.35 ? "#7fd45a" : l < 0.1 ? "#4fb043" : l < 0.45 ? "#3a8f37" : "#2a6e2c", x, y);
    }
    [[4, 6], [10, 9], [7, 11]].forEach(([x, y]) => R("#e63946", x, y));
  }

  /* ===== 3. Compteur de visites (chiffres qui défilent) ===== */
  const odo = $("#odometre");
  if (odo) {
    let total = 1;
    try {
      total = parseInt(localStorage.getItem("visites") || "0", 10) || 0;
      if (!sessionStorage.getItem("visite-comptee")) {
        total += 1;
        localStorage.setItem("visites", String(total));
        sessionStorage.setItem("visite-comptee", "1");
      }
    } catch { total = 1; }
    total = Math.max(0, Math.min(total, 999999));
    odo.setAttribute("aria-label", `${total} visite${total > 1 ? "s" : ""} sur cet ordinateur`);
    const rouleaux = [...String(total).padStart(6, "0")].map((d) => {
      const c = el("span", "chiffre");
      const r = el("span", "roule");
      r.dataset.d = d;
      for (let n = 0; n < 10; n++) r.append(el("span", null, String(n)));
      c.append(r);
      odo.append(c);
      return r;
    });
    const rouler = () => rouleaux.forEach((r, k) => {
      r.style.transitionDelay = `${k * 120}ms`;
      r.style.setProperty("--d", r.dataset.d);
    });
    if (calme || !("IntersectionObserver" in window)) rouler();
    else new IntersectionObserver(([e], o) => {
      if (e.isIntersecting) { o.disconnect(); setTimeout(rouler, 300); }
    }).observe(odo);
  }

  /* ===== 4. Boîte aux lettres : conseils pour le site, gardés sur cet ordinateur ===== */
  const CLE = "lettres-v1", MAX = 100;
  const dlg = $("#courrier"), form = $("#lettre-form"), liste = $("#lettre-liste");
  const nb = $("#lettre-nb"), statut = $("#lettre-statut");
  const btn = $("#boite"), bcv = $("#boite-cv");
  if (!dlg || !form || !btn || !bcv) return;

  const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const lire = () => {
    try {
      const v = JSON.parse(localStorage.getItem(CLE) || "[]");
      if (!Array.isArray(v)) return [];
      return v.filter((l) => l && typeof l.texte === "string").slice(0, MAX).map((l) => ({
        id: String(l.id || nouvelId()),
        nom: String(l.nom || "").slice(0, 30),
        texte: l.texte.slice(0, 500),
        date: Number(l.date) || 0
      }));
    } catch { return []; }
  };
  const ecrire = (a) => {
    try { localStorage.setItem(CLE, JSON.stringify(a)); return true; } catch { return false; }
  };
  const dire = (msg, erreur = false) => { statut.textContent = msg; statut.dataset.error = String(erreur); };
  const formatDate = (t) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(t));

  const dessinerBoite = (drapeau) => {
    const g = bcv.getContext("2d");
    const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    g.clearRect(0, 0, 16, 20);
    R("#6b4423", 7, 10, 3, 10); R("#4a2d14", 9, 10, 1, 10); R("#8a5a2e", 7, 10, 1, 10);
    R("#2a5ca3", 2, 4, 11, 6);
    R("#3d7fd1", 2, 4, 11, 5);
    R("#6aa3ee", 3, 3, 9, 1); R("#6aa3ee", 2, 4, 1, 3);
    R("#1d3f73", 10, 5, 1, 4); R("#e8e8e8", 9, 6);
    R("#1d3f73", 4, 6, 3, 1);
    if (drapeau) { R("#c9c9c9", 14, 1, 1, 6); R("#e63946", 12, 1, 2, 3); }
    else { R("#c9c9c9", 13, 5, 1, 4); R("#e63946", 14, 7, 1, 2); }
  };
  const majDrapeau = () => dessinerBoite(lire().length > 0);
  const majListe = () => {
    const l = lire();
    nb.textContent = String(l.length);
    btn.setAttribute("aria-label", `Ouvrir la boîte aux lettres, ${l.length} lettre${l.length > 1 ? "s" : ""}`);
    liste.replaceChildren();
    if (!l.length) { liste.append(el("li", "l-vide", "La boîte est vide pour l’instant.")); return; }
    l.forEach((x) => {
      const li = el("li");
      li.append(el("p", "l-texte", x.texte));
      li.append(el("small", "l-meta", `${x.nom || "Anonyme"} · ${x.date ? formatDate(x.date) : ""}`));
      const sup = el("button", "l-sup", "Supprimer");
      sup.type = "button";
      sup.addEventListener("click", () => {
        if (!window.confirm("Supprimer cette lettre ?")) return;
        ecrire(lire().filter((y) => y.id !== x.id));
        majListe(); majDrapeau();
      });
      li.append(sup);
      liste.append(li);
    });
  };

  const secouer = () => {
    btn.classList.remove("secoue");
    void btn.offsetWidth;
    btn.classList.add("secoue");
  };
  const envoler = (depart) => {
    const arrivee = () => {
      majDrapeau(); secouer();
      chat("chat:dire", { texte: "Merci ! Je le garde au chaud.", coeur: true });
    };
    if (calme || !document.body.animate) { arrivee(); return; }
    const cible = bcv.getBoundingClientRect();
    const env = el("div", "enveloppe");
    document.body.append(env);
    const x0 = depart.left + depart.width / 2 - 22, y0 = depart.top + depart.height / 2 - 15;
    const x1 = cible.left + cible.width / 2 - 22, y1 = cible.top + cible.height * 0.35 - 15;
    const a = env.animate([
      { transform: `translate(${x0}px, ${y0}px) rotate(-8deg) scale(1)` },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 90}px) rotate(10deg) scale(.85)`, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) rotate(0deg) scale(.25)` }
    ], { duration: 850, easing: "cubic-bezier(.4, 0, .6, 1)" });
    a.onfinish = () => { env.remove(); arrivee(); };
  };

  btn.addEventListener("click", () => {
    majListe(); majDrapeau(); /* relit le stockage à chaque ouverture */
    chat("chat:aller", { cible: $("#boite-zone"), texte: "Un courrier ? Glisse-le dedans !" });
    setTimeout(() => dlg.showModal(), calme ? 0 : 450);
  });
  $("#lettre-fermer").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const texte = form.elements.texte.value.trim();
    if (!texte) { dire("Écris un petit mot avant de le glisser dans la boîte.", true); return; }
    const lettres = lire();
    if (lettres.length >= MAX) { dire(`La boîte est pleine (${MAX} lettres au maximum).`, true); return; }
    lettres.unshift({ id: nouvelId(), nom: form.elements.nom.value.trim().slice(0, 30), texte: texte.slice(0, 500), date: Date.now() });
    if (!ecrire(lettres)) { dire("Impossible d’enregistrer : le stockage du navigateur est bloqué.", true); return; }
    const depart = $("#lettre-envoyer").getBoundingClientRect();
    form.reset(); dire("");
    dlg.close();
    majListe();
    envoler(depart);
  });

  $("#lettre-dl").addEventListener("click", () => {
    const l = lire();
    if (!l.length) { dire("Rien à télécharger : la boîte est vide.", true); return; }
    const txt = l.map((x) => `${x.nom || "Anonyme"} - ${x.date ? formatDate(x.date) : ""}\n${x.texte}`).join("\n\n----------\n\n");
    const url = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
    const a = el("a");
    a.href = url; a.download = "conseils-pour-le-site.txt";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  majListe();
  majDrapeau();
})();
