/* Shared UNIVERY appearance preference. Loaded before styles and application code. */
(() => {
  "use strict";
  const storageKey = "univery.appearance.v1";
  const legacyAdminKey = "univery.admin.theme";
  const darkQuery = "(prefers-color-scheme: dark)";
  const allowed = ["system", "light", "dark"];
  const normalize = (value) => allowed.includes(value) ? value : "system";
  const read = (key) => {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  };
  const write = (value) => {
    try { window.localStorage.setItem(storageKey, value); } catch (_) {}
  };
  const media = typeof window.matchMedia === "function" ? window.matchMedia(darkQuery) : null;
  // The customer preference is canonical; migrate the previous admin-only choice
  // when no customer preference has been saved yet.
  const saved = read(storageKey);
  const legacyAdmin = read(legacyAdminKey);
  let preference = normalize(allowed.includes(saved) ? saved : legacyAdmin);
  if (!allowed.includes(saved) && allowed.includes(legacyAdmin)) write(preference);

  function apply() {
    const resolved = preference === "system" ? (media?.matches ? "dark" : "light") : preference;
    const root = document.documentElement;
    root.dataset.themePreference = preference;
    // CSS always sees the actual palette, never the user's unresolved choice.
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#171816" : "#F7F7F2");
    document.querySelectorAll("[data-univery-theme-select]").forEach((select) => {
      if (select.value !== preference) select.value = preference;
    });
    return resolved;
  }

  function setPreference(value) {
    preference = normalize(value);
    write(preference);
    apply();
    return preference;
  }

  function optionsMarkup() {
    return [["system", "System"], ["light", "Light"], ["dark", "Dark"]]
      .map(([value, label]) => '<option value="' + value + '"' + (preference === value ? " selected" : "") + ">" + label + "</option>")
      .join("");
  }

  apply();
  window.UNIVERY_THEME = Object.freeze({ getPreference: () => preference, setPreference, optionsMarkup });
  document.addEventListener("change", (event) => {
    if (event.target?.matches?.("[data-univery-theme-select]")) setPreference(event.target.value);
  });
  function followSystem() {
    if (preference === "system") apply();
  }
  if (media?.addEventListener) media.addEventListener("change", followSystem);
  // Safari 13 supports MediaQueryList.addListener but not addEventListener.
  else media?.addListener?.(followSystem);
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    preference = normalize(read(storageKey));
    apply();
  });
})();
