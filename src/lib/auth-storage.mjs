const REMEMBER_PREFERENCE_KEY = "univery.auth.remember";

function read(store, key) {
  try { return store?.getItem(key) ?? null; } catch { return null; }
}

function write(store, key, value) {
  try {
    store?.setItem(key, value);
    return Boolean(store);
  } catch {
    return false;
  }
}

function remove(store, key) {
  try { store?.removeItem(key); } catch { /* Storage can be unavailable in private contexts. */ }
}

export function createAuthStorage({ localStorage, sessionStorage, storageKey = "univery-auth-v1" }) {
  const memory = new Map();
  let transientRemember = false;
  const shouldRemember = () => {
    const saved = read(localStorage, REMEMBER_PREFERENCE_KEY);
    return saved === null ? transientRemember : saved === "true";
  };
  // Supabase's PKCE verifier must survive an email link opened in another tab.
  // The actual access/refresh session still follows the user's remember choice.
  const isPkceVerifier = (key) => /-code-verifier$/u.test(key);

  return {
    getItem(key) {
      const source = shouldRemember() || isPkceVerifier(key) ? localStorage : sessionStorage;
      return read(source, key) ?? memory.get(key) ?? null;
    },
    setItem(key, value) {
      const persistent = shouldRemember() || isPkceVerifier(key);
      const destination = persistent ? localStorage : sessionStorage;
      const other = persistent ? sessionStorage : localStorage;
      remove(other, key);
      if (!write(destination, key, value)) memory.set(key, value);
      else memory.delete(key);
    },
    removeItem(key) {
      remove(localStorage, key);
      remove(sessionStorage, key);
      memory.delete(key);
    },
    setRemember(remember) {
      transientRemember = Boolean(remember);
      write(localStorage, REMEMBER_PREFERENCE_KEY, remember ? "true" : "false");
      if (!remember) {
        remove(localStorage, storageKey);
        const sessionValue = read(sessionStorage, storageKey);
        if (sessionValue) remove(sessionStorage, storageKey);
      }
    }
  };
}

export function rememberSession(storage, remember) {
  storage.setRemember(Boolean(remember));
}
