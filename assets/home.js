// Home page: "Try it in your browser" opens the app's own screens (/try/) in the page's
// language and theme: in a phone-sized window on wide screens, as a full page on phones.
(() => {
  const links = document.querySelectorAll("a[data-try]");
  const dlg = document.querySelector("dialog.try");
  const box = dlg && dlg.querySelector(".try-box");
  const wide = matchMedia("(min-width: 700px)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const address = () => {
    const opts = [];
    if (document.documentElement.lang === "ar") opts.push("ar");
    if (!dark.matches) opts.push("light");
    return "/try/" + (opts.length ? "#" + opts.join("-") : "");
  };
  links.forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      if (!wide.matches || !dlg || typeof dlg.showModal !== "function") {
        location.href = address();
        return;
      }
      const f = document.createElement("iframe");
      f.src = address();
      f.title = dlg.querySelector("h2").textContent;
      box.replaceChildren(f);
      dlg.showModal();
      f.focus();
    }),
  );
  if (!dlg || typeof dlg.showModal !== "function") return;
  const close = () => dlg.close();
  dlg.addEventListener("close", () => box.replaceChildren());
  dlg.querySelector(".try-close").addEventListener("click", close);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) close();
  });
})();

// Feature pictures: hide each until it has loaded, so it fades in over its blurred preview.
document.querySelectorAll(".lq").forEach((box) => {
  const img = box.querySelector("img");
  if (!img) return;
  const show = () => img.classList.add("in");
  img.addEventListener("load", show);
  img.addEventListener("error", show);
  if (img.complete && img.naturalWidth > 0) show();
  box.classList.add("wait");
});
