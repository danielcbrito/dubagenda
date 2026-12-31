/** Preserve the browser initialization from the former SPA entry, with cleanup. */
export function initializeClient() {
  if (typeof window === "undefined") return;
  const isChunkLoadError = (message: string) =>
    /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(message);
  const reloadOnce = () => {
    const key = "__chunk_reload_at";
    const now = Date.now();
    if (now - Number(sessionStorage.getItem(key) || 0) > 10_000) {
      sessionStorage.setItem(key, String(now));
      const url = new URL(window.location.href);
      url.searchParams.set("_r", String(now));
      window.location.replace(url.toString());
    }
  };
  const onError = (event: ErrorEvent) => {
    if (event.message && isChunkLoadError(event.message)) reloadOnce();
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (isChunkLoadError(event.reason?.message || String(event.reason || ""))) reloadOnce();
  };
  const syncSafariBrowserClass = () => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone = (navigator as Navigator & { standalone?: boolean }).standalone ||
      window.matchMedia("(display-mode: standalone)").matches;
    document.documentElement.classList.toggle("ios-safari-browser", isIOS && !isStandalone);
  };
  const displayMode = window.matchMedia("(display-mode: standalone)");
  syncSafariBrowserClass();
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("vite:preloadError", reloadOnce);
  displayMode.addEventListener?.("change", syncSafariBrowserClass);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("vite:preloadError", reloadOnce);
    displayMode.removeEventListener?.("change", syncSafariBrowserClass);
  };
}
