// Home page: "Try it in your browser" opens the app's own screens (/try/) in a phone-sized
// window on wide screens. On phones the link opens /try/ itself, full screen.
(() => {
  const dlg = document.querySelector("dialog.try");
  if (!dlg || typeof dlg.showModal !== "function") return;
  const box = dlg.querySelector(".try-box");
  const wide = matchMedia("(min-width: 700px)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const close = () => dlg.close();
  dlg.addEventListener("close", () => box.replaceChildren());
  dlg.querySelector(".try-close").addEventListener("click", close);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) close();
  });
  document.querySelectorAll("a[data-try]").forEach((a) =>
    a.addEventListener("click", (e) => {
      if (!wide.matches) return;
      e.preventDefault();
      const f = document.createElement("iframe");
      f.src = "/try/" + (dark.matches ? "" : "#light");
      f.title = dlg.querySelector("h2").textContent;
      box.replaceChildren(f);
      dlg.showModal();
      f.focus();
    }),
  );
})();
