(() => {
  "use strict";

  const DB_NAME = "portfolio-posts";
  const DB_VERSION = 1;
  const STORE_NAME = "posts";
  const MAX_FILES = 8;
  const MAX_POST_BYTES = 50 * 1024 * 1024;
  const form = document.querySelector("#post-form");
  const list = document.querySelector("#post-list");
  const status = document.querySelector("#posts-status");
  const countBadge = document.querySelector("#posts-count");
  const lightbox = document.querySelector("#lightbox");
  const urls = new Set();
  let database;

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.dataset.error = String(isError);
  };

  const openDatabase = () => new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Le stockage local n’est pas disponible dans ce navigateur."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Impossible d’ouvrir le stockage local."));
  });

  const getPosts = () => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => b.createdAt - a.createdAt));
    request.onerror = () => reject(request.error || new Error("Impossible de charger les publications."));
  });

  const savePost = (post) => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(post);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Impossible d’enregistrer la publication."));
    transaction.onabort = () => reject(transaction.error || new Error("L’enregistrement a été annulé."));
  });

  const removePost = (id) => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Impossible de supprimer la publication."));
    transaction.onabort = () => reject(transaction.error || new Error("La suppression a été annulée."));
  });

  const makeElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const formatDate = (timestamp) => new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(timestamp));

  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  };

  const formatLinkLabel = (rawUrl) => {
    try {
      const parsed = new URL(rawUrl);
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (parsed.hostname === "raw.githubusercontent.com" && segments.length >= 2) {
        return `${segments[0]}/${segments[1]} · ${segments[segments.length - 1]}`;
      }
      if (parsed.hostname === "github.com" && segments.length >= 2) {
        return `github.com/${segments[0]}/${segments[1]}`;
      }
      return parsed.hostname;
    } catch {
      return rawUrl;
    }
  };

  const makeExternalURL = (value) => {
    let url;
    try { url = new URL(value); } catch { throw new Error("Un des liens saisis n’est pas valide."); }
    if (url.protocol !== "https:") throw new Error("Les liens doivent impérativement commencer par https://.");
    if (url.hostname === "github.com") {
      const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
      if (match) {
        url.hostname = "raw.githubusercontent.com";
        url.pathname = `/${match[1]}/${match[2]}/${match[3]}/${match[4]}`;
      }
    }
    return url.href;
  };

  const openImagePreview = (src, alt) => {
    if (!lightbox || typeof lightbox.showModal !== "function") return;
    const img = lightbox.querySelector("img");
    const caption = lightbox.querySelector("p");
    if (!img) return;
    img.src = src;
    img.alt = alt;
    if (caption) caption.textContent = alt;
    lightbox.showModal();
  };

  if (lightbox) {
    const closeBtn = lightbox.querySelector(".fermer");
    closeBtn?.addEventListener("click", () => lightbox.close());
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) lightbox.close();
    });
  }

  const createPostCard = (post, index = 0, animer = false) => {
    const article = makeElement("article", animer ? "post-card entree" : "post-card");
    article.style.setProperty("--i", String(index % 6));

    const heading = makeElement("header", "post-heading");
    const authorName = (post.author || "Anonyme").trim();
    const avatar = makeElement("span", "post-avatar", [...authorName][0]?.toLocaleUpperCase("fr-FR") || "?");
    avatar.setAttribute("aria-hidden", "true");

    const identity = makeElement("div", "post-identity");
    identity.append(makeElement("p", "post-author", authorName));
    const time = makeElement("time", "post-date", formatDate(post.createdAt));
    time.dateTime = new Date(post.createdAt).toISOString();
    identity.append(time);

    const removeButton = makeElement("button", "post-delete", "Supprimer");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Supprimer la publication ${post.title}`);
    removeButton.addEventListener("click", async () => {
      if (!window.confirm("Supprimer cette publication et ses fichiers joints ?")) return;
      removeButton.disabled = true;
      try {
        await removePost(post.id);
        await renderPosts(null);
        setStatus("Publication supprimée.");
      } catch (error) {
        removeButton.disabled = false;
        setStatus(error.message, true);
      }
    });

    heading.append(avatar, identity, removeButton);

    const title = makeElement("h3", "post-title", post.title);
    const description = makeElement("p", "post-description", post.description);
    article.append(heading, title, description);

    if (post.images.length) {
      const gallery = makeElement("div", "post-images");
      gallery.setAttribute("aria-label", "Captures d’écran");
      post.images.forEach((file) => {
        const url = URL.createObjectURL(file.blob);
        urls.add(url);
        const btn = makeElement("button", "post-image-btn");
        btn.type = "button";
        btn.setAttribute("aria-label", `Agrandir ${file.name}`);
        const image = makeElement("img", "post-image");
        image.src = url;
        image.alt = file.name;
        image.loading = "lazy";
        image.decoding = "async";
        btn.append(image);
        btn.addEventListener("click", () => openImagePreview(url, file.name));
        gallery.append(btn);
      });
      article.append(gallery);
    }

    if (post.files.length || post.links.length) {
      const attachments = makeElement("div", "post-attachments");
      post.files.forEach((file) => {
        const sizeLabel = formatBytes(file.blob?.size);
        const label = sizeLabel ? `↓ ${file.name} (${sizeLabel})` : `↓ ${file.name}`;
        const link = makeElement("a", "post-attachment", label);
        const url = URL.createObjectURL(file.blob);
        urls.add(url);
        link.href = url;
        link.download = file.name;
        attachments.append(link);
      });
      post.links.forEach((url) => {
        const link = makeElement("a", "post-attachment post-attachment-link", `↗ ${formatLinkLabel(url)}`);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        attachments.append(link);
      });
      article.append(attachments);
    }

    return article;
  };

  const renderPosts = async (animer = "tout") => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
    const posts = await getPosts();
    if (countBadge) {
      countBadge.textContent = `${posts.length} publication${posts.length > 1 ? "s" : ""}`;
    }
    list.replaceChildren();
    if (!posts.length) {
      list.append(makeElement("p", "posts-empty", "Aucune publication pour le moment. Utilisez le formulaire ci-contre pour partager votre premier projet."));
      return;
    }
    posts.forEach((post, i) => list.append(createPostCard(post, i, animer === "tout" || animer === post.id)));
  };

  const filesFrom = (input) => Array.from(input.files || []);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("");

    const data = new FormData(form);
    const author = String(data.get("author") || "").trim();
    const title = String(data.get("title") || "").trim();
    const description = String(data.get("description") || "").trim();

    if (!author || !title || !description) {
      setStatus("Veuillez renseigner l’auteur, le titre et la description.", true);
      return;
    }

    const images = filesFrom(form.elements.images);
    const files = filesFrom(form.elements.files);
    const linkValues = String(data.get("links") || "").split(/\r?\n/).map((value) => value.trim()).filter(Boolean);

    if (images.length > MAX_FILES || files.length > MAX_FILES) {
      setStatus(`Limite de ${MAX_FILES} images et ${MAX_FILES} fichiers joints par publication.`, true);
      return;
    }
    if (images.some((file) => !file.type.startsWith("image/"))) {
      setStatus("Le champ captures d’écran accepte uniquement des fichiers image.", true);
      return;
    }

    let links;
    try {
      links = linkValues.map(makeExternalURL);
    } catch (error) {
      setStatus(error.message || "Vérifie les liens HTTPS saisis.", true);
      return;
    }

    const totalBytes = [...images, ...files].reduce((total, file) => total + file.size, 0);
    if (totalBytes > MAX_POST_BYTES) {
      setStatus("La taille totale des fichiers joints dépasse la limite de 50 Mo.", true);
      return;
    }

    const post = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      author,
      title,
      description,
      createdAt: Date.now(),
      images: images.map((blob) => ({ name: blob.name, blob })),
      files: files.map((blob) => ({ name: blob.name, blob })),
      links
    };

    try {
      await savePost(post);
      form.reset();
      await renderPosts(post.id);
      setStatus("Publication enregistrée localement.");
    } catch (error) {
      setStatus(`La publication n’a pas pu être enregistrée : ${error.message}`, true);
    }
  });

  const start = async () => {
    try { navigator.storage?.persist?.()?.catch(() => {}); } catch { /* sans importance */ }
    try {
      database = await openDatabase();
      await renderPosts();
    } catch (error) {
      setStatus(error.message || "Impossible de charger les publications.", true);
      list.replaceChildren(makeElement("p", "posts-empty", "Le fil des publications n’a pas pu être chargé."));
    }
  };

  start();
})();
