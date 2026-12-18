(() => {
  "use strict";

  const DB_NAME = "veyloria-posts";
  const DB_VERSION = 1;
  const STORE_NAME = "posts";
  const MAX_FILES = 8;
  const MAX_POST_BYTES = 50 * 1024 * 1024;
  const form = document.querySelector("#post-form");
  const list = document.querySelector("#post-list");
  const status = document.querySelector("#posts-status");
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
    request.onerror = () => reject(request.error || new Error("Impossible de charger les posts."));
  });

  const savePost = (post) => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(post);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Impossible d’enregistrer le post."));
    transaction.onabort = () => reject(transaction.error || new Error("L’enregistrement du post a été annulé."));
  });

  const removePost = (id) => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Impossible de supprimer le post."));
    transaction.onabort = () => reject(transaction.error || new Error("La suppression du post a été annulée."));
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

  const makeExternalURL = (value) => {
    let url;
    try { url = new URL(value); } catch { throw new Error("Un des liens n’est pas valide."); }
    if (url.protocol !== "https:") throw new Error("Les liens doivent commencer par https://.");
    if (url.hostname === "github.com") {
      const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
      if (match) {
        url.hostname = "raw.githubusercontent.com";
        url.pathname = `/${match[1]}/${match[2]}/${match[3]}/${match[4]}`;
      }
    }
    return url.href;
  };

  const createPostCard = (post, index = 0, animer = false) => {
    const article = makeElement("article", animer ? "post-card entree" : "post-card");
    article.style.setProperty("--i", String(index % 6));
    const heading = makeElement("header", "post-heading");
    const avatar = makeElement("span", "post-avatar", [...post.author.trim()][0]?.toLocaleUpperCase("fr-FR") || "?");
    avatar.setAttribute("aria-hidden", "true");
    const identity = makeElement("div");
    identity.append(makeElement("p", "post-author", post.author));
    const time = makeElement("time", "post-date", formatDate(post.createdAt));
    time.dateTime = new Date(post.createdAt).toISOString();
    identity.append(time);
    heading.append(avatar, identity);

    const title = makeElement("h3", "post-title", post.title);
    const description = makeElement("p", "post-description", post.description);
    article.append(heading, title, description);

    if (post.images.length) {
      const gallery = makeElement("div", "post-images");
      gallery.setAttribute("aria-label", "Captures d’écran");
      post.images.forEach((file) => {
        const image = makeElement("img", "post-image");
        const url = URL.createObjectURL(file.blob);
        urls.add(url);
        image.src = url;
        image.alt = file.name;
        image.loading = "lazy";
        image.decoding = "async";
        gallery.append(image);
      });
      article.append(gallery);
    }

    if (post.files.length || post.links.length) {
      const attachments = makeElement("div", "post-attachments");
      post.files.forEach((file) => {
        const link = makeElement("a", "post-attachment", `↓ ${file.name}`);
        const url = URL.createObjectURL(file.blob);
        urls.add(url);
        link.href = url;
        link.download = file.name;
        attachments.append(link);
      });
      post.links.forEach((url) => {
        const link = makeElement("a", "post-attachment", `↗ ${new URL(url).hostname}`);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        attachments.append(link);
      });
      article.append(attachments);
    }

    const removeButton = makeElement("button", "post-delete", "Supprimer ce post");
    removeButton.type = "button";
    removeButton.addEventListener("click", async () => {
      if (!window.confirm("Supprimer ce post et ses fichiers de ce navigateur ?")) return;
      removeButton.disabled = true;
      try {
        await removePost(post.id);
        await renderPosts(null);
        setStatus("Post supprimé.");
      } catch (error) {
        removeButton.disabled = false;
        setStatus(error.message, true);
      }
    });
    article.append(removeButton);
    return article;
  };

  const renderPosts = async (animer = "tout") => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
    const posts = await getPosts();
    list.replaceChildren();
    if (!posts.length) {
      list.append(makeElement("p", "posts-empty", "Pas encore de post. Le premier peut être le tien !"));
      return;
    }
    posts.forEach((post, i) => list.append(createPostCard(post, i, animer === "tout" || animer === post.id)));
  };

  const filesFrom = (input) => Array.from(input.files || []);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("");

    const data = new FormData(form);
    const images = filesFrom(form.elements.images);
    const files = filesFrom(form.elements.files);
    const linkValues = String(data.get("links") || "").split(/\r?\n/).map((value) => value.trim()).filter(Boolean);

    if (images.length > MAX_FILES || files.length > MAX_FILES) {
      setStatus(`Tu peux ajouter au maximum ${MAX_FILES} images et ${MAX_FILES} fichiers par post.`, true);
      return;
    }
    if (images.some((file) => !file.type.startsWith("image/"))) {
      setStatus("Choisis uniquement des images dans le champ captures d’écran.", true);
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
      setStatus("Les fichiers de ce post dépassent la limite de 50 Mo.", true);
      return;
    }

    const post = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      author: String(data.get("author")).trim(),
      title: String(data.get("title")).trim(),
      description: String(data.get("description")).trim(),
      createdAt: Date.now(),
      images: images.map((blob) => ({ name: blob.name, blob })),
      files: files.map((blob) => ({ name: blob.name, blob })),
      links
    };

    try {
      await savePost(post);
      form.reset();
      form.elements.author.value = "Veyloria";
      await renderPosts(post.id);
      setStatus("Ton post est publié sur cet appareil.");
    } catch (error) {
      setStatus(`Le post n’a pas pu être enregistré : ${error.message}`, true);
    }
  });

  const start = async () => {
    try { navigator.storage?.persist?.()?.catch(() => {}); } catch { /* sans importance */ }
    try {
      database = await openDatabase();
      await renderPosts();
    } catch (error) {
      setStatus(error.message || "Impossible de charger les posts.", true);
      list.replaceChildren(makeElement("p", "posts-empty", "Le fil n’a pas pu être chargé."));
    }
  };

  start();
})();
