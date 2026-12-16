(() => {
  "use strict";

  const list = document.querySelector("#post-list");
  const status = document.querySelector("#posts-status");
  const countBadge = document.querySelector("#posts-count");
  const lightbox = document.querySelector("#lightbox");

  const makeElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.dataset.error = String(isError);
  };

  const readURL = (value, label) => {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`${label} est manquant.`);
    }

    let url;
    try {
      url = new URL(value, document.baseURI);
    } catch {
      throw new Error(`${label} n’est pas une URL valide.`);
    }
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error(`${label} doit utiliser une adresse HTTPS valide.`);
    }
    return url.href;
  };

  const readEntries = (value, label) => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new Error(`${label} doit être une liste.`);
    return value;
  };

  const formatDate = (value) => {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) throw new Error("Une date de publication est invalide.");
    return {
      iso: date.toISOString(),
      label: new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(date)
    };
  };

  const openImagePreview = (src, alt) => {
    if (!lightbox || typeof lightbox.showModal !== "function") return;
    const image = lightbox.querySelector("img");
    const caption = lightbox.querySelector("p");
    image.src = src;
    image.alt = alt;
    caption.textContent = alt;
    lightbox.showModal();
  };

  if (lightbox) {
    lightbox.querySelector(".fermer")?.addEventListener("click", () => lightbox.close());
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) lightbox.close();
    });
  }

  const createPostCard = (post, index) => {
    if (!post || typeof post !== "object") throw new Error("Une publication est invalide.");
    for (const field of ["author", "title", "description", "date"]) {
      if (typeof post[field] !== "string" || !post[field].trim()) {
        throw new Error(`Le champ « ${field} » est obligatoire dans une publication.`);
      }
    }

    const article = makeElement("article", "post-card");
    article.style.setProperty("--i", String(index % 6));

    const heading = makeElement("header", "post-heading");
    const author = post.author.trim();
    const avatar = makeElement("span", "post-avatar", [...author][0].toLocaleUpperCase("fr-FR"));
    avatar.setAttribute("aria-hidden", "true");
    const identity = makeElement("div", "post-identity");
    identity.append(makeElement("p", "post-author", author));
    const date = formatDate(post.date);
    const time = makeElement("time", "post-date", date.label);
    time.dateTime = date.iso;
    identity.append(time);
    heading.append(avatar, identity);

    article.append(
      heading,
      makeElement("h3", "post-title", post.title.trim()),
      makeElement("p", "post-description", post.description.trim())
    );

    const images = readEntries(post.images, "images");
    if (images.length) {
      const gallery = makeElement("div", "post-images");
      gallery.setAttribute("aria-label", "Images de la publication");
      images.forEach((image) => {
        if (!image || typeof image.alt !== "string" || !image.alt.trim()) {
          throw new Error("Chaque image doit avoir une description « alt ».");
        }
        const src = readURL(image.src, "L’adresse d’une image");
        const button = makeElement("button", "post-image-btn");
        button.type = "button";
        button.setAttribute("aria-label", `Agrandir : ${image.alt}`);
        const element = makeElement("img", "post-image");
        element.src = src;
        element.alt = image.alt.trim();
        element.loading = "lazy";
        element.decoding = "async";
        button.append(element);
        button.addEventListener("click", () => openImagePreview(src, image.alt.trim()));
        gallery.append(button);
      });
      article.append(gallery);
    }

    const attachments = makeElement("div", "post-attachments");
    for (const field of ["files", "links"]) {
      readEntries(post[field], field).forEach((item) => {
        if (!item || typeof item.label !== "string" || !item.label.trim()) {
          throw new Error(`Chaque élément de « ${field} » doit avoir un libellé.`);
        }
        const link = makeElement("a", "post-attachment", `↗ ${item.label.trim()}`);
        link.href = readURL(item.url, `Le lien « ${item.label.trim()} »`);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        attachments.append(link);
      });
    }
    if (attachments.childElementCount) article.append(attachments);

    return article;
  };

  const loadPosts = async () => {
    try {
      const response = await fetch("data/publications.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(`Impossible de charger les publications (HTTP ${response.status}).`);
      const posts = await response.json();
      if (!Array.isArray(posts)) throw new Error("Le fichier publications.json doit contenir une liste JSON.");

      const fragment = document.createDocumentFragment();
      posts.forEach((post, index) => fragment.append(createPostCard(post, index)));
      list.replaceChildren(fragment);
      countBadge.textContent = `${posts.length} publication${posts.length > 1 ? "s" : ""}`;
      if (!posts.length) {
        list.append(makeElement("p", "posts-empty", "Aucune publication pour le moment."));
      }
      setStatus("");
    } catch (error) {
      list.replaceChildren(makeElement("p", "posts-empty", "Le fil des publications n’a pas pu être chargé."));
      setStatus(error.message || "Erreur lors du chargement des publications.", true);
    }
  };

  loadPosts();
})();
