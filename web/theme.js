// Runs before first paint so the page never flashes the wrong theme.
try {
  const saved = localStorage.getItem("margin-theme");
  document.documentElement.dataset.theme =
    saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
} catch { /* storage is blocked: keep the default */ }
