// Navbar, menu, language switch and the direct APK download for the Nuqta site.
// The Arabic text is the page's own markup, so it shows without waiting for this file.
// English comes from window.NUQTA_DICT.en, keyed by data-i18n (text), data-i18n-alt and
// data-i18n-aria; "{lang}" in data-src and data-srcset is replaced. index.html picks the first language.
(() => {
  const KEY = "nuqta-lang";
  const LANGS = ["ar", "en"];

  const SHARED = {
    ar: {
      langToggle: "EN",
      langToggleAria: "Switch to English",
    },
    en: {
      brand: "Nuqta",
      navAria: "Main",
      navFeatures: "Features",
      navScreens: "Inside the app",
      navPrivacy: "Privacy",
      navCta: "Get the app",
      langToggle: "عربي",
      langToggleAria: "التحويل للعربية",
      menuOpen: "Open menu",
      footTag: "Your gift-money book. An Android app.",
      footLinks: "Links",
      footPlay: "Google Play",
      footContact: "Contact us",
      footCopy: "© 2026 Bahaa Youssof",
    },
  };
  const page = window.NUQTA_DICT || { ar: {}, en: {} };
  const dict = { ar: { ...SHARED.ar, ...page.ar }, en: { ...SHARED.en, ...page.en } };

  document
    .querySelectorAll("[data-i18n]")
    .forEach((el) => (dict.ar[el.dataset.i18n] = el.textContent.trim()));
  document
    .querySelectorAll("[data-i18n-alt]")
    .forEach((el) => (dict.ar[el.dataset.i18nAlt] = el.alt));
  document
    .querySelectorAll("[data-i18n-aria]")
    .forEach((el) => (dict.ar[el.dataset.i18nAria] = el.getAttribute("aria-label")));

  // Both languages must carry the same keys, so neither page can drift.
  const missing = LANGS.flatMap((l) =>
    Object.keys(dict[l === "ar" ? "en" : "ar"])
      .filter((k) => !(k in dict[l]))
      .map((k) => `${l}.${k}`),
  );
  if (missing.length) console.error("nuqta i18n: missing keys", missing);

  const nav = document.querySelector(".nav");

  // Menu (mobile)
  const menuBtn = nav.querySelector(".menu-btn");
  const setMenu = (open) => {
    nav.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
  };
  menuBtn.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.querySelector(".nav-links").addEventListener("click", (e) => {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      menuBtn.focus();
    }
  });

  // Shadow after 40px of scroll
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Language
  const fromHash = () => (/^#(ar|en)$/.exec(location.hash) || [])[1];

  let lang;
  const apply = (l) => {
    lang = l;
    const t = dict[l];
    const get = (k) => (k in t ? t[k] : (console.error("nuqta i18n: no key", l, k), ""));
    const root = document.documentElement;
    root.lang = l;
    root.dir = l === "ar" ? "rtl" : "ltr";
    if (t.title) document.title = t.title;
    if (t.desc)
      document.querySelector('meta[name="description"]')?.setAttribute("content", t.desc);
    document
      .querySelectorAll("[data-i18n]")
      .forEach((el) => (el.textContent = get(el.dataset.i18n)));
    document
      .querySelectorAll("[data-i18n-alt]")
      .forEach((el) => (el.alt = get(el.dataset.i18nAlt)));
    document
      .querySelectorAll("[data-i18n-aria]")
      .forEach((el) => el.setAttribute("aria-label", get(el.dataset.i18nAria)));
    document
      .querySelectorAll("[data-src]")
      .forEach((el) => (el.src = el.dataset.src.replace(/\{lang\}/g, l)));
    document
      .querySelectorAll("[data-srcset]")
      .forEach((el) => (el.srcset = el.dataset.srcset.replace(/\{lang\}/g, l)));
    const btn = nav.querySelector(".lang-btn");
    btn.textContent = t.langToggle;
    btn.lang = l === "ar" ? "en" : "ar";
    btn.setAttribute("aria-label", t.langToggleAria);
  };

  nav.querySelector(".lang-btn").addEventListener("click", () => {
    const next = lang === "ar" ? "en" : "ar";
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    if (fromHash()) history.replaceState(null, "", "#" + next); // keep a deep link from overriding the choice
    apply(next);
  });
  addEventListener("hashchange", () => fromHash() && apply(fromHash()));

  apply(document.documentElement.lang);
  document.documentElement.classList.remove("i18n-pending");
})();

// Direct download: links marked data-apk point at the releases page until the newest
// published release's .apk is known, then at that file itself, so a tap downloads it.
// GitHub's /releases/latest skips drafts and prereleases. Any failure keeps the page link.
(() => {
  const links = document.querySelectorAll("a[data-apk]");
  if (!links.length || !window.fetch) return;
  fetch("https://api.github.com/repos/bahaayoussof/Nuqta/releases/latest", {
    headers: { Accept: "application/vnd.github+json" },
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      const apk = rel && (rel.assets || []).find((a) => /\.apk$/i.test(a.name || ""));
      const url = apk && apk.browser_download_url;
      if (!url || !/^https:\/\/github\.com\/bahaayoussof\/Nuqta\/releases\/download\//i.test(url)) return;
      links.forEach((a) => {
        a.href = url;
        a.setAttribute("download", "");
      });
    })
    .catch(() => {});
})();
