(() => {
  "use strict";

  const IS_BOT = /bot|crawler|spider|googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|lighthouse|pagespeed|headlesschrome|facebookexternalhit|twitterbot|discordbot/i.test(navigator.userAgent || "");
  const API_BASE = window.VISITS_API_URL || "https://portfolio-visits-api.onrender.com";
  const TOKEN_KEY = "portfolio-auth-token";
  const USER_KEY = "portfolio-auth-user";
  const ADMIN_NAME = "unjoueur001";
  const LANG_KEY = "portfolio-lang";
  const LAST_SEEN_KEY = "portfolio-notif-last-seen";

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
  const getCurrentUser = () => {
    if (window.PORTFOLIO_USER) return window.PORTFOLIO_USER;
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const isAdmin = (user) => Boolean(user && user.is_admin === true && (user.username || "").toLowerCase() === ADMIN_NAME);

  /* ========================================================================
   * 1. TRADUCTION COMPLÈTE (FR, EN, ES, DE, IT, PT, JA, ZH)
   * ======================================================================== */
  const SUPPORTED_LANGS = ["fr", "en", "es", "de", "it", "pt", "ja", "zh"];
  const LANG_LABELS = {
    fr: "🇫🇷 FR",
    en: "🇬🇧 EN",
    es: "🇪🇸 ES",
    de: "🇩🇪 DE",
    it: "🇮🇹 IT",
    pt: "🇵🇹 PT",
    ja: "🇯🇵 JA",
    zh: "🇨🇳 ZH"
  };

  const TZ_TO_LANG = [
    [/^(Europe\/Paris|Europe\/Brussels|Europe\/Luxembourg|Europe\/Monaco|America\/Montreal|America\/Toronto|Africa\/Casablanca|Africa\/Algiers|Africa\/Tunis|Africa\/Dakar|Indian\/Reunion)/i, "fr"],
    [/^(Europe\/Madrid|Atlantic\/Canary|America\/Mexico|America\/Bogota|America\/Lima|America\/Santiago|America\/Argentina|America\/Caracas|America\/Havana|America\/Montevideo)/i, "es"],
    [/^(Europe\/Berlin|Europe\/Vienna|Europe\/Zurich)/i, "de"],
    [/^(Europe\/Rome|Europe\/Vatican|Europe\/San_Marino)/i, "it"],
    [/^(Europe\/Lisbon|Atlantic\/Azores|America\/Sao_Paulo|America\/Fortaleza|America\/Recife|America\/Bahia)/i, "pt"],
    [/^(Asia\/Tokyo)/i, "ja"],
    [/^(Asia\/Shanghai|Asia\/Hong_Kong|Asia\/Taipei|Asia\/Macau|Asia\/Chongqing|Asia\/Urumqi)/i, "zh"],
    [/^(Europe\/London|Europe\/Dublin|America\/New_York|America\/Chicago|America\/Denver|America\/Los_Angeles|Australia\/|Pacific\/Auckland)/i, "en"]
  ];

  const detectLanguage = () => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    } catch {}

    const navLangs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ""];
    for (const raw of navLangs) {
      const code = String(raw || "").toLowerCase().split("-")[0];
      if (SUPPORTED_LANGS.includes(code)) return code;
    }

    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      for (const [re, code] of TZ_TO_LANG) {
        if (re.test(tz)) return code;
      }
    } catch {}

    return "fr";
  };

  /* Dictionnaire complet : clé = texte français normalisé -> [en, es, de, it, pt, ja, zh] */
  const ROWS = [
    ["Portfolio", "Portfolio", "Portafolio", "Portfolio", "Portfolio", "Portfólio", "ポートフォリオ", "作品集"],
    ["Galerie", "Gallery", "Galería", "Galerie", "Galleria", "Galeria", "ギャラリー", "画廊"],
    ["Publications", "Posts", "Publicaciones", "Beiträge", "Post", "Publicações", "投稿", "发布"],
    ["À propos", "About", "Acerca de", "Über mich", "Info", "Sobre", "プロフィール", "关于"],
    ["Profil", "Profile", "Perfil", "Profil", "Profilo", "Perfil", "プロフィール", "个人资料"],
    ["Aller au contenu principal", "Skip to main content", "Ir al contenido principal", "Zum Hauptinhalt springen", "Vai al contenuto principale", "Ir para o conteúdo principal", "メインコンテンツへ移動", "跳至主要内容"],
    ["← Retour au portfolio", "← Back to portfolio", "← Volver al portafolio", "← Zurück zum Portfolio", "← Torna al portfolio", "← Voltar ao portfólio", "← ポートフォリオに戻る", "← 返回作品集"],

    /* Hero & Stats */
    ["Création & Jeux vidéo", "Creation & Video Games", "Creación y Videojuegos", "Kreativität & Videospiele", "Creazione e Videogiochi", "Criação e Jogos", "クリエイション＆ゲーム", "创作与游戏"],
    ["Portfolio de Unjoueur001", "Unjoueur001's Portfolio", "Portafolio de Unjoueur001", "Portfolio von Unjoueur001", "Portfolio di Unjoueur001", "Portfólio de Unjoueur001", "Unjoueur001 のポートフォリオ", "Unjoueur001 的作品集"],
    ["Bienvenue sur le portfolio de Unjoueur001 — merci d'être passé le découvrir !", "Welcome to Unjoueur001's portfolio — thanks for stopping by!", "Bienvenido al portafolio de Unjoueur001 — ¡gracias por visitarlo!", "Willkommen im Portfolio von Unjoueur001 — danke fürs Vorbeischauen!", "Benvenuto nel portfolio di Unjoueur001 — grazie per la visita!", "Bem-vindo ao portfólio de Unjoueur001 — obrigado por visitar!", "Unjoueur001 のポートフォリオへようこそ！見てくれてありがとう！", "欢迎来到 Unjoueur001 的作品集 — 感谢你的访问！"],
    ["Explorer le portfolio", "Explore portfolio", "Explorar portafolio", "Portfolio entdecken", "Esplora portfolio", "Explorar portfólio", "ポートフォリオを見る", "探索作品集"],
    ["Voir les publications", "View posts", "Ver publicaciones", "Beiträge ansehen", "Vedi i post", "Ver publicações", "投稿を見る", "查看发布"],
    ["Pôles de projets", "Project areas", "Áreas de proyectos", "Projektbereiche", "Aree di progetto", "Áreas de projetos", "プロジェクト分野", "项目板块"],
    ["Captures sélectionnées", "Selected shots", "Capturas seleccionadas", "Ausgewählte Screenshots", "Scatti selezionati", "Capturas selecionadas", "厳選スクリーンショット", "精选截图"],
    ["% Indépendant", "% Independent", "% Independiente", "% Unabhängig", "% Indipendente", "% Independente", "% 個人制作", "% 独立制作"],

    /* Section Projets */
    ["Sélection", "Selection", "Selección", "Auswahl", "Selezione", "Seleção", "ピックアップ", "精选"],
    ["Projets & Réalisations", "Projects & Creations", "Proyectos y Creaciones", "Projekte & Werke", "Progetti e Creazioni", "Projetos e Criações", "プロジェクト＆作品", "项目与作品"],
    ["Un aperçu de mes travaux visuels, publications et créations en cours ou terminées.", "An overview of my visual work, posts, and ongoing or finished creations.", "Un vistazo a mis trabajos visuales, publicaciones y creaciones en curso o terminadas.", "Ein Überblick über meine visuellen Werke, Beiträge und laufenden oder fertigen Projekte.", "Una panoramica dei miei lavori visivi, post e creazioni in corso o completate.", "Uma visão geral dos meus trabalhos visuais, publicações e criações em andamento ou concluídas.", "ビジュアル作品、投稿、制作中および完成したクリエイションの紹介です。", "展示我的视觉作品、动态发布以及正在进行或已完成的创作。"],
    ["Photographie in-game", "In-game photography", "Fotografía in-game", "In-Game-Fotografie", "Fotografia in-game", "Fotografia in-game", "ゲーム内写真", "游戏摄影"],
    ["Galerie & Shaders", "Gallery & Shaders", "Galería y Shaders", "Galerie & Shader", "Galleria e Shader", "Galeria e Shaders", "ギャラリー＆シェーダー", "画廊与光影"],
    ["Série de captures d'écran réalisées dans Minecraft et d'autres univers virtuels, mettant en valeur ce que je vois et ce qui me plaît dans les jeux vidéo : paysages, ennemis, PNJ, etc.", "A collection of screenshots taken in Minecraft and other virtual worlds, highlighting what I love in video games: landscapes, enemies, NPCs, and more.", "Serie de capturas tomadas en Minecraft y otros mundos virtuales, destacando lo que me gusta de los videojuegos: paisajes, enemigos, PNJ, etc.", "Eine Sammlung von Screenshots aus Minecraft und anderen virtuellen Welten: Landschaften, Gegner, NPCs und mehr.", "Raccolta di screenshot realizzati in Minecraft e altri mondi virtuali: paesaggi, nemici, PNG e altro.", "Série de capturas feitas no Minecraft e em outros mundos virtuais: paisagens, inimigos, NPCs e muito mais.", "Minecraftなどの仮想世界で撮影したスクリーンショット集。風景、敵、NPCなどゲームの魅力を切り取っています。", "在 Minecraft 和其他虚拟世界中拍摄的截图合集，展现我喜爱的游戏风景、敌人、NPC 等画面。"],
    ["Découvrir la galerie →", "Explore gallery →", "Descubrir galería →", "Galerie entdecken →", "Scopri la galleria →", "Explorar galeria →", "ギャラリーを見る →", "浏览画廊 →"],
    ["Publications & Ressources", "Posts & Resources", "Publicaciones y Recursos", "Beiträge & Ressourcen", "Post e Risorse", "Publicações e Recursos", "投稿＆リソース", "动态与资源"],
    ["Espace Posts & Ressources", "Posts & Resources Hub", "Espacio de Posts y Recursos", "Beiträge & Ressourcen", "Area Post e Risorse", "Espaço de Posts e Recursos", "投稿＆リソース", "动态与资源区"],
    ["Consultez mes publications officielles, captures, vidéos et fichiers à télécharger.", "Browse my official posts, screenshots, videos, and downloadable files.", "Consulta mis publicaciones oficiales, capturas, videos y archivos descargables.", "Entdecke meine offiziellen Beiträge, Screenshots, Videos und Downloads.", "Esplora i miei post ufficiali, screenshot, video e file scaricabili.", "Confira minhas publicações oficiais, capturas, vídeos e arquivos para baixar.", "公式投稿、スクリーンショット、動画、ダウンロード用ファイルをチェックできます。", "查看我的官方动态、截图、视频以及可供下载的文件。"],
    ["Accéder aux posts →", "Go to posts →", "Ir a los posts →", "Zu den Beiträgen →", "Vai ai post →", "Acessar posts →", "投稿へ行く →", "进入动态 →"],
    ["Projet secret", "Secret project", "Proyecto secreto", "Geheimprojekt", "Progetto segreto", "Projeto secreto", "秘密プロジェクト", "神秘项目"],
    ["Chargement à 99 %…", "Loading 99%…", "Cargando al 99 %…", "Lädt bei 99 %…", "Caricamento al 99%…", "Carregando 99%…", "99% 読み込み中…", "加载至 99%…"],
    ["Ce pôle de projet est presque terminé… depuis très longtemps. Promis, il arrive bientôt.", "This project has been almost finished… for a very long time. Promise, it's coming soon.", "Este proyecto está casi terminado… desde hace mucho tiempo. Prometido, llegará pronto.", "Dieses Projekt ist fast fertig… schon sehr lange. Versprochen, es kommt bald.", "Questo progetto è quasi finito… da molto tempo. Promesso, arriva presto.", "Este projeto está quase pronto… há muito tempo. Prometo que chega em breve.", "このプロジェクトはもうすぐ完成…のはずが長い間このままです。きっともうすぐ！", "这个项目很久以前就快完成了……保证很快推出。"],
    ["Ne pas cliquer", "Do not click", "No hacer clic", "Nicht klicken", "Non cliccare", "Não clique", "クリック禁止", "请勿点击"],

    /* Section À propos */
    ["À propos de ce portfolio", "About this portfolio", "Acerca de este portafolio", "Über dieses Portfolio", "Informazioni su questo portfolio", "Sobre este portfólio", "このポートフォリオについて", "关于本作品集"],
    ["Passionné par l'univers du jeu vidéo et la création numérique, je conçois ce portfolio pour rassembler mes captures d'écran artistiques, partager des fichiers utiles et documenter mes projets web.", "Passionate about video games and digital creation, I built this portfolio to gather my artistic screenshots, share useful files, and document my web projects.", "Apasionado por los videojuegos y la creación digital, diseño este portafolio para reunir mis capturas artísticas, compartir archivos útiles y documentar mis proyectos web.", "Aus Leidenschaft für Videospiele und digitale Kreation habe ich dieses Portfolio erstellt, um meine Screenshots zu sammeln, nützliche Dateien zu teilen und meine Webprojekte zu dokumentieren.", "Appassionato di videogiochi e creazione digitale, realizzo questo portfolio per raccogliere i miei screenshot artistici, condividere file utili e documentare i miei progetti web.", "Apaixonado por videogames e criação digital, criei este portfólio para reunir minhas capturas artísticas, compartilhar arquivos úteis e documentar meus projetos web.", "ビデオゲームとデジタル制作が大好きで、アートなスクリーンショットや便利なファイル、Webプロジェクトをまとめるためにこのポートフォリオを作りました。", "我热爱电子游戏与数字创作，建立这个作品集用来收藏我的艺术截图、分享实用文件并记录我的网页项目。"],
    ["Photographie virtuelle", "Virtual photography", "Fotografía virtual", "Virtuelle Fotografie", "Fotografia virtuale", "Fotografia virtual", "バーチャル写真", "虚拟摄影"],
    ["Shaders & Direction artistique", "Shaders & Art Direction", "Shaders y Dirección artística", "Shader & Art Direction", "Shader e Direzione artistica", "Shaders e Direção de arte", "シェーダー＆アートディレクション", "光影与美术指导"],
    ["Partage de ressources", "Resource sharing", "Compartir recursos", "Ressourcen teilen", "Condivisione risorse", "Compartilhamento de recursos", "リソース共有", "资源分享"],

    /* Galerie (projet1.html) */
    ["Photographie in-game · 6 clichés", "In-game photography · 6 shots", "Fotografía in-game · 6 fotos", "In-Game-Fotografie · 6 Bilder", "Fotografia in-game · 6 scatti", "Fotografia in-game · 6 fotos", "ゲーム内写真 · 6作品", "游戏摄影 · 6 张精选"],
    ["Sélection de captures d'écran réalisées en jeu, axées sur la lumière naturelle, les reflets et les ambiances atmosphériques. Cliquez sur une image pour l'ouvrir en plein écran.", "A selection of in-game screenshots focused on natural light, reflections, and atmospheric moods. Click any image to view it full screen.", "Selección de capturas tomadas en el juego, centradas en la luz natural, los reflejos y las atmósferas. Haz clic en una imagen para verla en pantalla completa.", "Auswahl an In-Game-Screenshots mit Fokus auf natürlichem Licht, Reflexionen und Atmosphäre. Klicke auf ein Bild für Vollbild.", "Selezione di screenshot di gioco incentrati su luce naturale, riflessi e atmosfera. Clicca su un'immagine per aprirla a schermo intero.", "Seleção de capturas focadas em luz natural, reflexos e atmosfera. Clique em uma imagem para abrir em tela cheia.", "自然光や反射、空気感にこだわったゲーム内スクリーンショット集です。画像をクリックすると全画面で開きます。", "精选游戏内截图，聚焦自然光线、倒影与氛围感。点击任意图片即可全屏查看。"],
    ["Coucher de soleil à travers les nuages", "Sunset through the clouds", "Atardecer entre las nubes", "Sonnenuntergang durch die Wolken", "Tramonto tra le nuvole", "Pôr do sol entre as nuvens", "雲間からの夕日", "穿过云层的日落"],
    ["Lumière dorée filtrant à travers la forêt", "Golden light filtering through the forest", "Luz dorada filtrándose por el bosque", "Goldenes Licht durch den Wald", "Luce dorata che filtra nel bosco", "Luz dourada filtrando pela floresta", "森を通り抜ける黄金の光", "穿透森林的金色光芒"],
    ["Soleil bas sur un biome polaire", "Low sun over a polar biome", "Sol bajo sobre un bioma polar", "Tiefe Sonne über einem Polarbiom", "Sole basso su un bioma polare", "Sol baixo sobre um bioma polar", "極地バイオームの低い太陽", "极地群系上的低垂太阳"],
    ["Clair de lune au-dessus de l'océan", "Moonlight over the ocean", "Luz de luna sobre el océano", "Mondlicht über dem Ozean", "Chiaro di luna sull'oceano", "Luar sobre o oceano", "海の上の月明かり", "海面上的月光"],
    ["Plaines baignées par les rayons du matin", "Plains bathed in morning sunbeams", "Llanuras bañadas por los rayos de la mañana", "Ebenen im Morgenlicht", "Pianure illuminate dai raggi del mattino", "Planícies banhadas pelos raios da manhã", "朝日に照らされた草原", "沐浴在晨光中的平原"],
    ["La lune à l'horizon sous un ciel nuageux", "The moon on the horizon under a cloudy sky", "La luna en el horizonte bajo un cielo nublado", "Der Mond am Horizont unter bewölktem Himmel", "La luna all'orizzonte sotto un cielo nuvoloso", "A lua no horizonte sob um céu nublado", "曇り空の地平線に浮かぶ月", "多云天空下地平线上的月亮"],

    /* Publications (projet2.html) */
    ["Journal de bord", "Devlog", "Diario", "Tagebuch", "Diario", "Diário", "開発日誌", "日志"],
    ["Mes publications", "My posts", "Mis publicaciones", "Meine Beiträge", "I miei post", "Minhas publicações", "投稿一覧", "我的发布"],
    ["Actualités, captures, vidéos, fichiers et ressources publiés par Unjoueur001.", "News, screenshots, videos, files, and resources published by Unjoueur001.", "Noticias, capturas, videos, archivos y recursos publicados por Unjoueur001.", "Neuigkeiten, Screenshots, Videos, Dateien und Ressourcen von Unjoueur001.", "Novità, screenshot, video, file e risorse pubblicati da Unjoueur001.", "Novidades, capturas, vídeos, arquivos e recursos publicados por Unjoueur001.", "Unjoueur001 が公開したニュース、スクリーンショット、動画、ファイル、リソースです。", "由 Unjoueur001 发布的动态、截图、视频、文件与资源。"],
    ["Fil des publications", "Posts feed", "Publicaciones", "Beitrags-Feed", "Feed dei post", "Feed de publicações", "投稿フィード", "动态列表"],
    ["Publier un nouveau post", "Publish a new post", "Publicar nuevo post", "Neuen Beitrag veröffentlichen", "Pubblica un nuovo post", "Publicar novo post", "新しい投稿を作成", "发布新动态"],
    ["Publier le post →", "Publish post →", "Publicar →", "Beitrag veröffentlichen →", "Pubblica post →", "Publicar post →", "投稿を公開 →", "发布动态 →"],
    ["Aucune publication pour le moment.", "No posts yet.", "No hay publicaciones por ahora.", "Noch keine Beiträge.", "Nessun post al momento.", "Nenhuma publicação por enquanto.", "まだ投稿はありません。", "暂时还没有动态。"],
    ["Chargement…", "Loading…", "Cargando…", "Wird geladen…", "Caricamento…", "Carregando…", "読み込み中…", "加载中…"],
    ["Chargement des publications…", "Loading posts…", "Cargando publicaciones…", "Beiträge werden geladen…", "Caricamento post…", "Carregando publicações…", "投稿を読み込み中…", "正在加载动态…"],
    ["Réveil du serveur en cours, merci de patienter quelques secondes…", "Waking up the server, please wait a few seconds…", "Despertando el servidor, espera unos segundos…", "Server wacht auf, bitte einen Moment warten…", "Avvio del server in corso, attendi qualche secondo…", "Acordando o servidor, aguarde alguns segundos…", "サーバーを起動中です。数秒お待ちください…", "正在唤醒服务器，请稍候几秒…"],
    ["Serveur indisponible", "Server unavailable", "Servidor no disponible", "Server nicht erreichbar", "Server non disponibile", "Servidor indisponível", "サーバーに接続できません", "服务器暂不可用"],
    ["Impossible de joindre le serveur pour le moment.", "Unable to reach the server right now.", "No se puede conectar con el servidor ahora mismo.", "Der Server ist momentan nicht erreichbar.", "Impossibile contattare il server al momento.", "Não foi possível conectar ao servidor agora.", "現在サーバーに接続できません。", "暂时无法连接到服务器。"],
    ["Réessayer", "Retry", "Reintentar", "Erneut versuchen", "Riprova", "Tentar novamente", "再試行", "重试"],

    /* Décor, Chat, Crédits & Saisons */
    ["Cliquez sur une carte pour explorer.", "Click a card to explore.", "Haz clic en una tarjeta para explorar.", "Klicke auf eine Karte zum Entdecken.", "Clicca su una scheda per esplorare.", "Clique em um cartão para explorar.", "カードをクリックして探索しよう。", "点击卡片开始探索。"],
    ["Maison du chat", "Cat's house", "Casa del gato", "Katzenhaus", "Casa del gatto", "Casa do gato", "ネコの家", "小猫小屋"],
    ["VISITES", "VISITS", "VISITAS", "BESUCHE", "VISITE", "VISITAS", "訪問数", "访问量"],
    ["compteur global", "global counter", "contador global", "Gesamtzähler", "contatore globale", "contador global", "合計カウンター", "总访问计数"],
    ["global · en direct", "global · live", "global · en vivo", "global · live", "globale · live", "global · ao vivo", "グローバル・リアルタイム", "全球 · 实时"],
    ["Boîte à conseils", "Suggestion box", "Buzón de ideas", "Ideenbox", "Casella consigli", "Caixa de ideias", "目安箱", "建议箱"],
    ["Crédits & Mentions", "Credits & Info", "Créditos", "Credits & Hinweise", "Crediti", "Créditos", "クレジット", "致谢与说明"],
    ["Créateur du site", "Site creator", "Creador del sitio", "Ersteller", "Creatore del sito", "Criador do site", "サイト制作者", "网站作者"],
    ["Aide au code", "Coding help", "Ayuda de código", "Code-Hilfe", "Aiuto al codice", "Ajuda no código", "コード支援", "代码协助"],
    ["Aide à ranger les fichiers", "File organization help", "Ayuda para ordenar archivos", "Hilfe beim Sortieren", "Aiuto nell'organizzazione", "Ajuda para organizar arquivos", "ファイル整理支援", "文件整理协助"],
    ["Mascotte interactive", "Interactive mascot", "Mascota interactiva", "Interaktives Maskottchen", "Mascotte interattiva", "Mascote interativo", "インタラクティブ・マスコット", "互动吉祥物"],
    ["Mon GitHub", "My GitHub", "Mi GitHub", "Mein GitHub", "Il mio GitHub", "Meu GitHub", "自分の GitHub", "我的 GitHub"],
    ["Fichiers du site", "Site source files", "Archivos del sitio", "Quellcode", "File del sito", "Arquivos do site", "サイトのソース", "网站源码"],
    ["Version actuelle : V°7", "Current version: V°7", "Versión actual: V°7", "Aktuelle Version: V°7", "Versione attuale: V°7", "Versão atual: V°7", "現在のバージョン：V°7", "当前版本：V°7"],
    ["Période :", "Season:", "Estación:", "Jahreszeit:", "Stagione:", "Estação:", "季節：", "季节："],
    ["❄️ Hiver (Noël)", "❄️ Winter (Christmas)", "❄️ Invierno (Navidad)", "❄️ Winter (Weihnachten)", "❄️ Inverno (Natale)", "❄️ Inverno (Natal)", "❄️ 冬（クリスマス）", "❄️ 冬季（圣诞）"],
    ["🌸 Printemps", "🌸 Spring", "🌸 Primavera", "🌸 Frühling", "🌸 Primavera", "🌸 Primavera", "🌸 春", "🌸 春季"],
    ["☀️ Été", "☀️ Summer", "☀️ Verano", "☀️ Sommer", "☀️ Estate", "☀️ Verão", "☀️ 夏", "☀️ 夏季"],
    ["🍂 Automne", "🍂 Autumn", "🍂 Otoño", "🍂 Herbst", "🍂 Autunno", "🍂 Outono", "🍂 秋", "🍂 秋季"],

    /* Boîte à conseils Privé / Public */
    ["🔒 Privé (seul Unjoueur001 lit)", "🔒 Private (only Unjoueur001 reads)", "🔒 Privado (solo Unjoueur001 lee)", "🔒 Privat (nur Unjoueur001 liest)", "🔒 Privato (legge solo Unjoueur001)", "🔒 Privado (só Unjoueur001 lê)", "🔒 非公開（Unjoueur001 のみ閲覧）", "🔒 私密（仅 Unjoueur001 可见）"],
    ["🌐 Public (GitHub)", "🌐 Public (GitHub)", "🌐 Público (GitHub)", "🌐 Öffentlich (GitHub)", "🌐 Pubblico (GitHub)", "🌐 Público (GitHub)", "🌐 公開（GitHub）", "🌐 公开（GitHub）"],
    ["Envoie un message directement à Unjoueur001 sans compte GitHub. Seul Unjoueur001 pourra le lire.", "Send a message directly to Unjoueur001 without a GitHub account. Only Unjoueur001 can read it.", "Envía un mensaje directamente a Unjoueur001 sin cuenta de GitHub. Solo Unjoueur001 podrá leerlo.", "Sende eine Nachricht direkt an Unjoueur001 ohne GitHub-Konto. Nur Unjoueur001 kann sie lesen.", "Invia un messaggio direttamente a Unjoueur001 senza account GitHub. Solo Unjoueur001 potrà leggerlo.", "Envie uma mensagem diretamente para Unjoueur001 sem conta no GitHub. Só Unjoueur001 poderá ler.", "GitHubアカウントなしで Unjoueur001 に直接メッセージを送れます。閲覧できるのは Unjoueur001 のみです。", "无需 GitHub 账号即可直接向 Unjoueur001 发送消息。仅 Unjoueur001 本人可见。"],
    ["Tu peux proposer une idée, signaler un bug ou laisser un avis en ouvrant une issue publique sur le dépôt GitHub du projet.", "You can suggest an idea, report a bug, or leave feedback by opening a public issue on the project's GitHub repository.", "Puedes proponer una idea, reportar un error o dejar tu opinión abriendo un issue público en el repositorio de GitHub.", "Du kannst eine Idee vorschlagen, einen Fehler melden oder Feedback geben, indem du ein öffentliches GitHub-Issue öffnest.", "Puoi proporre un'idea, segnalare un bug o lasciare un commento aprendo una issue pubblica su GitHub.", "Você pode sugerir uma ideia, relatar um bug ou deixar um comentário abrindo uma issue pública no GitHub.", "プロジェクトのGitHubリポジトリで公開Issueを作成して、アイデアやバグ報告、感想を送れます。", "你可以在项目的 GitHub 仓库中提交公开 Issue，提出建议、反馈问题或留下评价。"],
    ["Important : ton message sera public et un compte GitHub est nécessaire.", "Important: your message will be public and a GitHub account is required.", "Importante: tu mensaje será público y se necesita una cuenta de GitHub.", "Wichtig: Deine Nachricht ist öffentlich und ein GitHub-Konto ist erforderlich.", "Importante: il tuo messaggio sarà pubblico ed è necessario un account GitHub.", "Importante: sua mensagem será pública e é necessária uma conta no GitHub.", "注意：メッセージは公開され、GitHubアカウントが必要です。", "注意：你的消息将公开发布，且需要 GitHub 账号。"],
    ["Ton pseudo (optionnel)", "Your nickname (optional)", "Tu apodo (opcional)", "Dein Spitzname (optional)", "Il tuo nickname (opzionale)", "Seu apelido (opcional)", "ニックネーム（任意）", "你的昵称（可选）"],
    ["Écris ton conseil, ton avis ou signale un bug...", "Write your tip, feedback, or report a bug...", "Escribe tu consejo, opinión o reporta un error...", "Schreib deinen Tipp, dein Feedback oder melde einen Bug...", "Scrivi il tuo consiglio, parere o segnala un bug...", "Escreva sua dica, opinião ou relate um bug...", "アドバイスや感想、バグ報告を書いてください…", "写下你的建议、意见或反馈 bug…"],
    ["Envoyer en privé →", "Send privately →", "Enviar en privado →", "Privat senden →", "Invia in privato →", "Enviar em privado →", "非公開で送信 →", "私密发送 →"],
    ["Ouvrir une issue GitHub ↗", "Open a GitHub issue ↗", "Abrir un issue en GitHub ↗", "GitHub-Issue öffnen ↗", "Apri una issue GitHub ↗", "Abrir issue no GitHub ↗", "GitHub Issue を開く ↗", "打开 GitHub Issue ↗"],

    /* Bulles du chat, du petit caillou QR et de Pierre */
    ["Bienvenue sur le portfolio !", "Welcome to the portfolio!", "¡Bienvenido al portafolio!", "Willkommen im Portfolio!", "Benvenuto nel portfolio!", "Bem-vindo ao portfólio!", "ポートフォリオへようこそ！", "欢迎来到作品集！"],
    ["Ravi de vous accompagner.", "Happy to guide you around.", "Encantado de acompañarte.", "Schön, dich zu begleiten.", "Felice di accompagnarti.", "Feliz em acompanhar você.", "ご案内できて嬉しいです。", "很高兴陪伴你浏览。"],
    ["Belle sélection de projets.", "Nice selection of projects.", "Buena selección de proyectos.", "Schöne Projektauswahl.", "Bella selezione di progetti.", "Bela seleção de projetos.", "素敵なプロジェクト特集ですね。", "很棒的项目精选。"],
    ["N'hésitez pas à explorer !", "Feel free to explore!", "¡No dudes en explorar!", "Schau dich gerne um!", "Sentiti libero di esplorare!", "Fique à vontade para explorar!", "自由に探索してみてね！", "欢迎随意探索！"],
    ["Merci pour votre visite.", "Thanks for visiting!", "Gracias por tu visita.", "Danke für deinen Besuch.", "Grazie per la visita.", "Obrigado pela visita.", "ご訪問ありがとうございます。", "感谢你的来访。"],
    ["C'est pas un arbre, c'est un QR code sauvage !", "That's not a tree, it's a wild QR code!", "¡No es un árbol, es un código QR salvaje!", "Das ist kein Baum, sondern ein wilder QR-Code!", "Non è un albero, è un codice QR selvatico!", "Não é uma árvore, é um QR code selvagem!", "木じゃないよ、野生のQRコードだ！", "那不是树，是野生的二维码！"],
    ["Brrr... j'ai trop froid, mon eau a gelé !", "Brrr... I'm freezing, my water froze!", "¡Brrr... tengo mucho frío, mi agua se congeló!", "Brrr... mir ist so kalt, mein Wasser ist gefroren!", "Brrr... ho troppo freddo, la mia acqua si è congelata!", "Brrr... estou com muito frio, minha água congelou!", "ブルブル…寒すぎて水が凍っちゃった！", "好冷呀……我的水都结冰了！"],
    ["Gla-gla ! Un peu de soleil ne ferait pas de mal...", "Brrr! A little sunshine wouldn't hurt...", "¡Qué frío! Un poco de sol no vendría mal...", "Bibber! Ein bisschen Sonne wäre nicht schlecht...", "Brrr! Un po' di sole non farebbe male...", "Brrr! Um pouco de sol não faria mal...", "ガタガタ！少し日差しが欲しいな…", "冻僵了！来点阳光就好了……"],
    ["Mes cailloux claquent des dents tellement il fait froid !", "My pebbles are chattering it's so cold!", "¡Mis piedritas tiritan del frío que hace!", "Meine Steine klappern vor Kälte!", "I miei sassolini battono i denti dal freddo!", "Minhas pedrinhas estão batendo de tanto frio!", "寒すぎて小石がガチガチ震えてるよ！", "冷得我的小石头都在打颤了！"],
    ["Ouf, j'ai trop chaud ! Toute mon eau s'est évaporée...", "Phew, it's so hot! All my water evaporated...", "¡Uf, qué calor! Toda mi agua se evaporó...", "Uff, mir ist so heiß! Mein ganzes Wasser ist verdunstet...", "Uff, fa troppo caldo! Tutta la mia acqua è evaporata...", "Ufa, que calor! Toda a minha água evaporou...", "ふう、暑すぎる！水が全部蒸発しちゃった…", "呼，太热了！我的水全都蒸发了……"],
    ["Pfiou, je cuis au soleil comme un galet sur la plage !", "Phew, I'm baking in the sun like a beach pebble!", "¡Uf, me aso al sol como una piedra en la playa!", "Puh, ich brate in der Sonne wie ein Strandkiesel!", "Uff, sto cuocendo al sole come un sasso in spiaggia!", "Ufa, estou assando ao sol como uma pedra na praia!", "浜辺の小石みたいに太陽で焼けてるよ！", "天哪，我在太阳下烤得像沙滩上的鹅卵石！"],
    ["Il fait une chaleur de four aujourd'hui !", "It's boiling hot today!", "¡Hace un calor de horno hoy!", "Heute ist es glühend heiß!", "Oggi fa un caldo da forno!", "Está um calor de forno hoje!", "今日はオーブンみたいに暑いね！", "今天热得像烤炉一样！"],
    ["Je suis trop content ! Le printemps est là et ma fontaine coule !", "I'm so happy! Spring is here and my fountain is flowing!", "¡Estoy súper feliz! ¡Llegó la primavera y mi fuente fluye!", "Ich bin so glücklich! Der Frühling ist da und mein Brunnen fließt!", "Sono felicissimo! È arrivata la primavera e la mia fontana scorre!", "Estou tão feliz! A primavera chegou e minha fonte está correndo!", "すごく嬉しい！春が来て噴水が流れてるよ！", "我太开心了！春天来了，我的喷泉又流淌起来了！"],
    ["Quel beau temps, je me sens super bien !", "What lovely weather, I feel great!", "¡Qué buen tiempo, me siento genial!", "Was für ein schönes Wetter, ich fühle mich super!", "Che bel tempo, mi sento benissimo!", "Que tempo lindo, estou me sentindo ótimo!", "いい天気だな、最高に気分がいいよ！", "天气真好，我感觉棒极了！"],
    ["Vive le printemps, l'eau est toute fraîche !", "Hooray for spring, the water is nice and fresh!", "¡Viva la primavera, el agua está fresquita!", "Es lebe der Frühling, das Wasser ist schön frisch!", "Viva la primavera, l'acqua è freschissima!", "Viva a primavera, a água está bem fresquinha!", "春万歳！水がとっても冷たくて気持ちいい！", "春天万岁，泉水真清凉！"],
    ["Je suis encore trop content ! J'adore les feuilles d'automne !", "I'm still so happy! I love autumn leaves!", "¡Sigo súper feliz! ¡Me encantan las hojas de otoño!", "Ich bin immer noch so glücklich! Ich liebe Herbstblätter!", "Sono ancora felicissimo! Adoro le foglie d'autunno!", "Ainda estou super feliz! Amo folhas de outono!", "まだまだご機嫌だよ！紅葉が大好き！", "我还是很开心！我最喜欢秋天的落叶了！"],
    ["L'automne c'est parfait, ni trop chaud ni trop froid !", "Autumn is perfect — not too hot, not too cold!", "¡El otoño es perfecto, ni muy caliente ni muy frío!", "Der Herbst ist perfekt – nicht zu heiß und nicht zu kalt!", "L'autunno è perfetto, né troppo caldo né troppo freddo!", "O outono é perfeito, nem muito quente nem muito frio!", "秋は完璧だね、暑すぎず寒すぎず！", "秋天太完美了，不冷也不热！"],
    ["Tout va bien pour un caillou heureux !", "All is well for a happy pebble!", "¡Todo va bien para una piedrita feliz!", "Alles bestens für einen glücklichen Stein!", "Tutto bene per un sassolino felice!", "Tudo ótimo para uma pedrinha feliz!", "幸せな小石にとってすべて順調だよ！", "对一颗快乐的小石头来说一切都好！"],

    /* Notifications */
    ["Notifications", "Notifications", "Notificaciones", "Benachrichtigungen", "Notifiche", "Notificações", "お知らせ", "通知"],
    ["Activer les alertes", "Enable browser alerts", "Activar alertas", "Alerts aktivieren", "Attiva avvisi", "Ativar alertas", "通知をオンにする", "开启浏览器通知"],
    ["Alertes activées ✓", "Alerts enabled ✓", "Alertas activadas ✓", "Alerts aktiv ✓", "Avvisi attivi ✓", "Alertas ativos ✓", "通知オン ✓", "通知已开启 ✓"],
    ["Alertes bloquées", "Alerts blocked", "Alertas bloqueadas", "Alerts blockiert", "Avvisi bloccati", "Alertas bloqueados", "通知ブロック中", "通知已屏蔽"],
    ["Aucune notification pour le moment.", "No notifications yet.", "No hay notificaciones por ahora.", "Noch keine Benachrichtigungen.", "Nessuna notifica al momento.", "Nenhuma notificação por enquanto.", "お知らせはまだありません。", "暂时没有通知。"],
    ["Envoyer une notification", "Send a notification", "Enviar notificación", "Benachrichtigung senden", "Invia notifica", "Enviar notificação", "お知らせを送信", "发送通知"],
    ["Modifier la notification", "Edit notification", "Editar notificación", "Benachrichtigung bearbeiten", "Modifica notifica", "Editar notificação", "お知らせを編集", "编辑通知"],
    ["Enregistrer", "Save", "Guardar", "Speichern", "Salva", "Salvar", "保存", "保存"],
    ["Annuler", "Cancel", "Cancelar", "Abbrechen", "Annulla", "Cancelar", "キャンセル", "取消"],
    ["Modifier", "Edit", "Editar", "Bearbeiten", "Modifica", "Editar", "編集", "编辑"],
    ["Supprimer", "Delete", "Eliminar", "Löschen", "Elimina", "Excluir", "削除", "删除"],
    ["Fermer", "Close", "Cerrar", "Schließen", "Chiudi", "Fechar", "閉じる", "关闭"],
    ["Ouvrir le lien ↗", "Open link ↗", "Abrir enlace ↗", "Link öffnen ↗", "Apri link ↗", "Abrir link ↗", "リンクを開く ↗", "打开链接 ↗"]
  ];

  const DICT = { en: {}, es: {}, de: {}, it: {}, pt: {}, ja: {}, zh: {} };
  const TARGET_ORDER = ["en", "es", "de", "it", "pt", "ja", "zh"];
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  ROWS.forEach((row) => {
    const key = norm(row[0]);
    TARGET_ORDER.forEach((lang, idx) => {
      if (row[idx + 1]) DICT[lang][key] = row[idx + 1];
    });
  });

  const DAY_NIGHT_WORDS = {
    en: { Jour: "Day", Nuit: "Night", Aube: "Dawn", Crépuscule: "Dusk" },
    es: { Jour: "Día", Nuit: "Noche", Aube: "Alba", Crépuscule: "Ocaso" },
    de: { Jour: "Tag", Nuit: "Nacht", Aube: "Morgengrauen", Crépuscule: "Abendrot" },
    it: { Jour: "Giorno", Nuit: "Notte", Aube: "Alba", Crépuscule: "Crepuscolo" },
    pt: { Jour: "Dia", Nuit: "Noite", Aube: "Alvorada", Crépuscule: "Crepúsculo" },
    ja: { Jour: "昼", Nuit: "夜", Aube: "夜明け", Crépuscule: "夕暮れ" },
    zh: { Jour: "白天", Nuit: "夜晚", Aube: "黎明", Crépuscule: "黄昏" }
  };

  let currentLang = IS_BOT ? "fr" : detectLanguage();
  const originalTexts = new WeakMap();
  const originalPlaceholders = new WeakMap();

  const COUNT_WORDS = {
    en: (n) => `${n} post${n > 1 ? "s" : ""}`,
    es: (n) => `${n} publicación${n > 1 ? "es" : ""}`.replace("ciónes", "ciones"),
    de: (n) => `${n} Beitrag${n > 1 ? "" : ""}`.replace("Beitrag", n > 1 ? "Beiträge" : "Beitrag"),
    it: (n) => `${n} post`,
    pt: (n) => `${n} publicaç${n > 1 ? "ões" : "ão"}`,
    ja: (n) => `${n} 件の投稿`,
    zh: (n) => `${n} 条动态`
  };

  const tr = (frText) => {
    const key = norm(frText);
    if (!key || currentLang === "fr") return frText;
    const exact = DICT[currentLang]?.[key];
    if (exact) return exact;

    /* Compteur "0 publication" / "3 publications" */
    const mCount = /^(\d+)\s+publications?$/i.exec(key);
    if (mCount && COUNT_WORDS[currentLang]) {
      return COUNT_WORDS[currentLang](Number(mCount[1]));
    }

    /* Traduction dynamique du badge "☀️ Jour · 14h58" / "🌙 Nuit · 22h10" / Aube / Crépuscule */
    const dn = DAY_NIGHT_WORDS[currentLang];
    if (dn && /^(☀️|🌙|🌅|🌇)?\s*(Jour|Nuit|Aube|Crépuscule)\s*·/.test(key)) {
      return key
        .replace("Jour", dn.Jour)
        .replace("Nuit", dn.Nuit)
        .replace("Aube", dn.Aube)
        .replace("Crépuscule", dn.Crépuscule);
    }
    return frText;
  };

  const TRANSLATABLE_SELECTORS = [
    ".skip-link",
    ".nav-links a",
    "#nav-profil-btn > span:last-child",
    "[class*='cycle']",
    ".hero-badge",
    ".hero h1",
    ".hero-subtitle",
    ".hero-actions .btn",
    ".stat span",
    ".section-tag",
    ".section-header h2",
    ".section-header p",
    ".projet-card .etiquette",
    ".projet-card h3",
    ".projet-card p",
    ".projet-card .btn",
    ".apropos-texte h2",
    ".apropos-texte p",
    ".competences li",
    ".btn-retour",
    ".page-header h1",
    ".page-header p",
    ".item-galerie figcaption",
    ".feed-header h2",
    ".feed-count",
    ".posts-empty",
    ".api-loader-text",
    ".api-error-box .btn",
    ".bulle-chat",
    ".bulle-pierre",
    ".cabane-etiquette",
    ".panneau-titre",
    ".panneau-pied",
    ".boite-etiquette",
    ".credits h2",
    ".credits li > span",
    ".version-site",
    ".saison-label",
    "#courrier-titre",
    ".courrier-tab",
    ".courrier-aide",
    ".courrier-actions button",
    ".courrier-actions a",
    "#studio-titre",
    "#studio-submit",
    "[data-i18n]"
  ].join(", ");

  let applyingLang = false;
  let lastEmittedLang = "";
  const applyLanguage = (lang) => {
    currentLang = SUPPORTED_LANGS.includes(lang) ? lang : "fr";
    document.documentElement.lang = currentLang;
    applyingLang = true;

    try {
      document.querySelectorAll(TRANSLATABLE_SELECTORS).forEach((node) => {
        const allowRich = node.classList.contains("courrier-aide") || Boolean(node.closest(".page-header"));
        if (node.children.length > 0 && !node.dataset.i18n && !allowRich) return;
        const currentNorm = norm(node.textContent);
        if (!originalTexts.has(node)) {
          const key = node.dataset.i18n || currentNorm;
          originalTexts.set(node, key);
        } else if (
          DICT.en[currentNorm] ||
          /^\d+\s+publications?$/i.test(currentNorm) ||
          /^(☀️|🌙|🌅|🌇)?\s*(Jour|Nuit|Aube|Crépuscule)\s*·/.test(currentNorm)
        ) {
          originalTexts.set(node, currentNorm);
        }
        const base = originalTexts.get(node);
        if (!base) return;
        const translated = tr(base);
        if (node.textContent !== translated) node.textContent = translated;
      });

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        if (!originalPlaceholders.has(el)) {
          originalPlaceholders.set(el, el.getAttribute("placeholder") || "");
        }
        const basePh = originalPlaceholders.get(el);
        if (!basePh) return;
        const translatedPh = tr(basePh);
        if (el.getAttribute("placeholder") !== translatedPh) {
          el.setAttribute("placeholder", translatedPh);
        }
      });
    } finally {
      applyingLang = false;
    }
    if (lastEmittedLang !== currentLang) {
      lastEmittedLang = currentLang;
      document.dispatchEvent(new CustomEvent("lang:change", { detail: { lang: currentLang } }));
    }
  };

  /* ========================================================================
   * 2. INTERFACE BARRE DE NAVIGATION (Sélecteur langue + Cloche notifications)
   * ======================================================================== */
  const navInner = document.querySelector(".nav-inner");
  let bellBtn = null;
  let badgeEl = null;
  let langSelect = null;

  if (navInner && !IS_BOT) {
    const tools = document.createElement("div");
    tools.className = "nav-tools";

    langSelect = document.createElement("select");
    langSelect.id = "lang-switcher";
    langSelect.className = "lang-switcher";
    langSelect.setAttribute("aria-label", "Choisir la langue du site");
    SUPPORTED_LANGS.forEach((code) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = LANG_LABELS[code];
      langSelect.appendChild(opt);
    });
    langSelect.value = currentLang;
    langSelect.addEventListener("change", () => {
      const chosen = langSelect.value;
      try { localStorage.setItem(LANG_KEY, chosen); } catch {}
      applyLanguage(chosen);
      renderNotifList();
      syncPermissionButton();
    });

    bellBtn = document.createElement("button");
    bellBtn.type = "button";
    bellBtn.id = "notif-bell-btn";
    bellBtn.className = "notif-bell-btn";
    bellBtn.setAttribute("aria-label", "Ouvrir les notifications");
    bellBtn.setAttribute("aria-haspopup", "dialog");
    bellBtn.innerHTML = `<span aria-hidden="true">🔔</span><span id="notif-badge" class="notif-badge" hidden>0</span>`;
    badgeEl = bellBtn.querySelector("#notif-badge");

    tools.append(langSelect, bellBtn);
    navInner.appendChild(tools);
  }

  /* ========================================================================
   * 3. PANNEAU DE NOTIFICATIONS + ÉDITION ADMIN (Unjoueur001)
   * ======================================================================== */
  const dialog = document.createElement("dialog");
  dialog.id = "notif-dialog";
  dialog.className = "notif-dialog";
  dialog.setAttribute("aria-labelledby", "notif-dialog-titre");
  dialog.innerHTML = `
    <div class="notif-head">
      <h2 id="notif-dialog-titre" data-i18n="Notifications">Notifications</h2>
      <div class="notif-head-actions">
        <button type="button" id="notif-perm-btn" class="notif-perm-btn"></button>
        <button type="button" id="notif-close-btn" class="cookie-close" aria-label="Fermer">✕</button>
      </div>
    </div>

    <form id="notif-admin-form" class="notif-admin-form" hidden>
      <div class="notif-admin-head">
        <strong id="notif-form-heading" data-i18n="Envoyer une notification">Envoyer une notification</strong>
        <button type="button" id="notif-edit-cancel" class="notif-cancel-btn" hidden data-i18n="Annuler">Annuler</button>
      </div>
      <input id="notif-input-title" type="text" maxlength="120" required placeholder="Titre de la notification">
      <textarea id="notif-input-msg" rows="3" maxlength="600" required placeholder="Message à envoyer aux visiteurs..."></textarea>
      <input id="notif-input-link" type="text" maxlength="500" placeholder="Lien optionnel (ex: projet2.html ou https://...)">
      <div class="notif-admin-foot">
        <span id="notif-admin-status" class="studio-status" role="status" aria-live="polite"></span>
        <button type="submit" id="notif-submit-btn" class="btn btn-primary" data-i18n="Envoyer une notification">Envoyer une notification</button>
      </div>
    </form>

    <div id="notif-list" class="notif-list" aria-live="polite"></div>
  `;
  document.body.appendChild(dialog);

  const toastBox = document.createElement("div");
  toastBox.className = "notif-toast-box";
  toastBox.setAttribute("aria-live", "polite");
  document.body.appendChild(toastBox);

  const permBtn = dialog.querySelector("#notif-perm-btn");
  const closeBtn = dialog.querySelector("#notif-close-btn");
  const adminForm = dialog.querySelector("#notif-admin-form");
  const formHeading = dialog.querySelector("#notif-form-heading");
  const cancelEditBtn = dialog.querySelector("#notif-edit-cancel");
  const inTitle = dialog.querySelector("#notif-input-title");
  const inMsg = dialog.querySelector("#notif-input-msg");
  const inLink = dialog.querySelector("#notif-input-link");
  const adminStatus = dialog.querySelector("#notif-admin-status");
  const submitNotifBtn = dialog.querySelector("#notif-submit-btn");
  const notifListEl = dialog.querySelector("#notif-list");

  let notifications = [];
  let editingId = null;

  const getLastSeen = () => {
    try { return Number(localStorage.getItem(LAST_SEEN_KEY) || "0") || 0; } catch { return 0; }
  };
  const setLastSeen = (ts) => {
    try { localStorage.setItem(LAST_SEEN_KEY, String(ts)); } catch {}
  };

  const formatDate = (ts) => {
    const d = new Date(Number(ts || 0) * 1000);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(currentLang, { dateStyle: "medium", timeStyle: "short" }).format(d);
  };

  const syncAdminForm = (user) => {
    const admin = isAdmin(user);
    if (adminForm) adminForm.hidden = !admin;
    renderNotifList();
  };

  const syncPermissionButton = () => {
    if (!permBtn) return;
    if (!("Notification" in window)) {
      permBtn.hidden = true;
      return;
    }
    permBtn.hidden = false;
    if (Notification.permission === "granted") {
      permBtn.textContent = tr("Alertes activées ✓");
      permBtn.disabled = true;
      permBtn.dataset.state = "granted";
    } else if (Notification.permission === "denied") {
      permBtn.textContent = tr("Alertes bloquées");
      permBtn.disabled = true;
      permBtn.dataset.state = "denied";
    } else {
      permBtn.textContent = tr("Activer les alertes");
      permBtn.disabled = false;
      permBtn.dataset.state = "default";
    }
  };

  permBtn?.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    try {
      const res = await Notification.requestPermission();
      syncPermissionButton();
      if (res === "granted") {
        new Notification("Portfolio de Unjoueur001", {
          body: tr("Alertes activées ✓"),
          icon: "favicon.png"
        });
      }
    } catch {}
  });

  const resetEditMode = () => {
    editingId = null;
    adminForm?.reset();
    if (formHeading) {
      formHeading.dataset.i18n = "Envoyer une notification";
      formHeading.textContent = tr("Envoyer une notification");
    }
    if (submitNotifBtn) {
      submitNotifBtn.dataset.i18n = "Envoyer une notification";
      submitNotifBtn.textContent = tr("Envoyer une notification");
    }
    if (cancelEditBtn) cancelEditBtn.hidden = true;
  };

  const startEditMode = (n) => {
    editingId = n.id;
    if (inTitle) inTitle.value = n.title || "";
    if (inMsg) inMsg.value = n.message || "";
    if (inLink) inLink.value = n.link || "";
    if (formHeading) {
      formHeading.dataset.i18n = "Modifier la notification";
      formHeading.textContent = tr("Modifier la notification");
    }
    if (submitNotifBtn) {
      submitNotifBtn.dataset.i18n = "Enregistrer";
      submitNotifBtn.textContent = tr("Enregistrer");
    }
    if (cancelEditBtn) cancelEditBtn.hidden = false;
    inTitle?.focus();
  };

  cancelEditBtn?.addEventListener("click", () => {
    resetEditMode();
    if (adminStatus) adminStatus.textContent = "";
  });

  adminForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = inTitle?.value.trim() || "";
    const message = inMsg?.value.trim() || "";
    const link = inLink?.value.trim() || "";
    if (!title || !message) return;

    if (submitNotifBtn) submitNotifBtn.disabled = true;
    if (adminStatus) { adminStatus.textContent = "…"; adminStatus.dataset.error = "false"; }

    const isEditing = editingId !== null;
    const url = isEditing ? `${API_BASE}/api/notifications/${editingId}` : `${API_BASE}/api/notifications`;
    const method = isEditing ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title, message, link })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);

      resetEditMode();
      if (adminStatus) {
        adminStatus.textContent = isEditing ? "Notification modifiée !" : "Notification envoyée !";
        adminStatus.dataset.error = "false";
      }
      await fetchNotifications(false);
    } catch (err) {
      if (adminStatus) { adminStatus.textContent = err.message; adminStatus.dataset.error = "true"; }
    } finally {
      if (submitNotifBtn) submitNotifBtn.disabled = false;
    }
  });

  const showToast = (n) => {
    const toast = document.createElement("div");
    toast.className = "notif-toast";
    const strong = document.createElement("strong");
    strong.textContent = `🔔 ${n.title || ""}`;
    const p = document.createElement("p");
    p.textContent = n.message || "";
    toast.append(strong, p);
    toast.addEventListener("click", () => {
      toast.remove();
      openNotifDialog();
    });
    toastBox.appendChild(toast);
    setTimeout(() => toast.remove(), 6500);
  };

  const renderNotifList = () => {
    if (!notifListEl) return;
    notifListEl.replaceChildren();
    if (!notifications.length) {
      const empty = document.createElement("p");
      empty.className = "notif-empty";
      empty.textContent = tr("Aucune notification pour le moment.");
      notifListEl.appendChild(empty);
      return;
    }

    const admin = isAdmin(getCurrentUser());
    notifications.forEach((n) => {
      const item = document.createElement("article");
      item.className = "notif-item";

      const top = document.createElement("div");
      top.className = "notif-item-top";
      const h3 = document.createElement("h3");
      h3.textContent = n.title;
      const time = document.createElement("time");
      time.textContent = formatDate(n.updated_at || n.created_at);
      top.append(h3, time);

      const p = document.createElement("p");
      p.textContent = n.message;

      item.append(top, p);

      const foot = document.createElement("div");
      foot.className = "notif-item-foot";

      if (n.link) {
        const a = document.createElement("a");
        a.className = "notif-link";
        a.href = n.link;
        if (n.link.startsWith("http")) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        a.textContent = tr("Ouvrir le lien ↗");
        foot.appendChild(a);
      }

      if (admin) {
        const actions = document.createElement("div");
        actions.className = "notif-item-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "notif-edit-btn";
        editBtn.textContent = `✏️ ${tr("Modifier")}`;
        editBtn.addEventListener("click", () => startEditMode(n));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "notif-del-btn";
        delBtn.textContent = `🗑️ ${tr("Supprimer")}`;
        delBtn.addEventListener("click", async () => {
          if (!confirm(`Supprimer la notification « ${n.title} » ?`)) return;
          try {
            const res = await fetch(`${API_BASE}/api/notifications/${n.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${getToken()}` }
            });
            if (!res.ok) throw new Error("Suppression refusée.");
            if (editingId === n.id) resetEditMode();
            await fetchNotifications(false);
          } catch (err) {
            alert(err.message);
          }
        });

        actions.append(editBtn, delBtn);
        foot.appendChild(actions);
      }

      if (foot.childElementCount) item.appendChild(foot);
      notifListEl.appendChild(item);
    });
  };

  const updateBadge = () => {
    if (!badgeEl) return;
    const lastSeen = getLastSeen();
    const unread = notifications.filter((n) => (n.updated_at || n.created_at || 0) > lastSeen).length;
    badgeEl.textContent = unread > 9 ? "9+" : String(unread);
    badgeEl.hidden = unread === 0;
  };

  let initialized = false;
  let notifLoading = true;

  const renderNotifLoading = () => {
    if (!notifListEl) return;
    notifListEl.innerHTML = `<div class="api-loader"><span class="api-spinner" aria-hidden="true"></span><span class="api-loader-text">Chargement des notifications…</span></div>`;
  };

  const fetchNotifications = async (allowAlert = true) => {
    notifLoading = true;
    if (dialog.open && !initialized) renderNotifLoading();
    try {
      const res = await fetch(`${API_BASE}/api/notifications`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.notifications)) return;

      const prevLatest = notifications.reduce((m, n) => Math.max(m, n.updated_at || n.created_at || 0), getLastSeen());
      notifications = data.notifications;

      const fresh = notifications.filter((n) => (n.updated_at || n.created_at || 0) > prevLatest);
      if (allowAlert && fresh.length && !dialog.open) {
        const latest = fresh[0];
        if ("Notification" in window && Notification.permission === "granted") {
          const osNotif = new Notification(latest.title, {
            body: latest.message,
            icon: "favicon.png"
          });
          osNotif.onclick = () => {
            window.focus();
            if (latest.link) window.location.href = latest.link;
            else openNotifDialog();
          };
        } else if (initialized) {
          showToast(latest);
        }
      }

      initialized = true;
      updateBadge();
      if (dialog.open) renderNotifList();
    } catch {
      if (dialog.open && !initialized) renderNotifList();
    } finally {
      notifLoading = false;
    }
  };

  const openNotifDialog = () => {
    syncPermissionButton();
    syncAdminForm(getCurrentUser());
    if (!initialized && notifLoading) renderNotifLoading();
    else renderNotifList();
    if (!dialog.open) dialog.showModal();
    const latestTs = notifications.reduce((m, n) => Math.max(m, n.updated_at || n.created_at || 0), Math.floor(Date.now() / 1000));
    setLastSeen(latestTs);
    updateBadge();
    fetchNotifications(false);
  };

  bellBtn?.addEventListener("click", openNotifDialog);
  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  /* ========================================================================
   * 4. BOÎTE À CONSEILS : CHOIX PRIVÉ (SEUL UNJOUEUR001 LIT) / PUBLIC (GITHUB)
   * ======================================================================== */
  const courrierDialog = document.getElementById("courrier");
  if (courrierDialog) {
    const tabs = courrierDialog.querySelectorAll(".courrier-tab");
    const panels = courrierDialog.querySelectorAll(".courrier-panel");
    const privateForm = courrierDialog.querySelector("#courrier-private-form");
    const senderInput = courrierDialog.querySelector("#courrier-sender");
    const msgInput = courrierDialog.querySelector("#courrier-message");
    const privateStatus = courrierDialog.querySelector("#courrier-private-status");
    const privateSubmit = courrierDialog.querySelector("#courrier-private-submit");
    const adminInbox = courrierDialog.querySelector("#courrier-admin-inbox");
    const inboxList = courrierDialog.querySelector("#courrier-inbox-list");

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.courrierMode;
        tabs.forEach((t) => {
          const active = t.dataset.courrierMode === mode;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        panels.forEach((p) => {
          p.hidden = p.dataset.courrierPanel !== mode;
        });
      });
    });

    courrierDialog.querySelectorAll(".courrier-close-alt").forEach((btn) => {
      btn.addEventListener("click", () => courrierDialog.close());
    });

    const loadAdminInbox = async () => {
      if (!adminInbox || !inboxList) return;
      const user = getCurrentUser();
      if (!isAdmin(user)) {
        adminInbox.hidden = true;
        return;
      }
      adminInbox.hidden = false;
      inboxList.innerHTML = `<div class="api-loader"><span class="api-spinner" aria-hidden="true"></span><span class="api-loader-text">Chargement des messages privés…</span></div>`;
      try {
        const res = await fetch(`${API_BASE}/api/feedback`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${getToken()}` }
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        const msgs = Array.isArray(data.messages) ? data.messages : [];
        inboxList.replaceChildren();
        if (!msgs.length) {
          const empty = document.createElement("p");
          empty.className = "notif-empty";
          empty.textContent = "Aucun message privé reçu pour le moment.";
          inboxList.appendChild(empty);
          return;
        }
        msgs.forEach((m) => {
          const item = document.createElement("article");
          item.className = "notif-item";
          const top = document.createElement("div");
          top.className = "notif-item-top";
          const h4 = document.createElement("h3");
          h4.textContent = `🔒 ${m.sender || "Anonyme"}`;
          const time = document.createElement("time");
          time.textContent = formatDate(m.created_at);
          top.append(h4, time);
          const p = document.createElement("p");
          p.textContent = m.message;
          const foot = document.createElement("div");
          foot.className = "notif-item-foot";
          const del = document.createElement("button");
          del.type = "button";
          del.className = "notif-del-btn";
          del.textContent = "🗑️ Supprimer";
          del.addEventListener("click", async () => {
            if (!confirm("Supprimer ce message privé ?")) return;
            const r = await fetch(`${API_BASE}/api/feedback/${m.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${getToken()}` }
            });
            if (r.ok) loadAdminInbox();
          });
          foot.appendChild(del);
          item.append(top, p, foot);
          inboxList.appendChild(item);
        });
      } catch {
        inboxList.innerHTML = `<p class="notif-empty">Impossible de charger les messages privés.</p>`;
      }
    };

    document.getElementById("boite")?.addEventListener("click", () => {
      const user = getCurrentUser();
      if (senderInput && !senderInput.value && user?.username) {
        senderInput.value = user.username;
      }
      if (privateStatus) privateStatus.textContent = "";
      loadAdminInbox();
    });

    privateForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = msgInput?.value.trim() || "";
      const sender = senderInput?.value.trim() || "Anonyme";
      if (!message) return;

      if (privateSubmit) privateSubmit.disabled = true;
      if (privateStatus) {
        privateStatus.textContent = "Envoi en cours (réveil du serveur si besoin)…";
        privateStatus.dataset.error = "false";
      }

      try {
        const res = await fetch(`${API_BASE}/api/feedback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sender, message })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || `Erreur ${res.status}`);
        if (msgInput) msgInput.value = "";
        if (privateStatus) {
          privateStatus.textContent = "Message privé envoyé à Unjoueur001 !";
          privateStatus.dataset.error = "false";
        }
        if (isAdmin(getCurrentUser())) loadAdminInbox();
      } catch (err) {
        if (privateStatus) {
          privateStatus.textContent = err.message || "Erreur lors de l'envoi.";
          privateStatus.dataset.error = "true";
        }
      } finally {
        if (privateSubmit) privateSubmit.disabled = false;
      }
    });
  }

  document.addEventListener("auth:change", (e) => {
    syncAdminForm(e.detail?.user || null);
  });

  if (!IS_BOT) {
    applyLanguage(currentLang);
    /* Traduit aussi les éléments ajoutés après chargement (Profil, Jour/Nuit, bulle du chat, compteur) */
    let moTimer = 0;
    const mo = new MutationObserver(() => {
      if (applyingLang || currentLang === "fr") return;
      clearTimeout(moTimer);
      moTimer = setTimeout(() => applyLanguage(currentLang), 120);
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });

    syncPermissionButton();
    syncAdminForm(getCurrentUser());
    fetchNotifications(true);
    setInterval(() => {
      if (document.visibilityState === "visible") fetchNotifications(true);
    }, 30_000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") fetchNotifications(true);
    });
  }
})();
