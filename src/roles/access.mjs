const ROLE_ORDER = Object.freeze(["customer", "merchant", "rider", "influencer"]);

const MODE_BY_ROLE = Object.freeze({
  customer: "customer",
  merchant: "merchant",
  rider: "rider",
  influencer: "ambassador"
});

const ROLE_BY_MODE = Object.freeze({
  customer: "customer",
  merchant: "merchant",
  rider: "rider",
  ambassador: "influencer"
});

const ACCOUNT_MODE_KEY_PREFIX = "univery.active-mode.v1.";

function asRoles(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((role) => typeof role === "string").map((role) => role.trim().toLowerCase()))];
}

/**
 * Returns the ordinary account modes backed by approved Supabase user_roles.
 * Administrator access is intentionally isolated from the ordinary switcher.
 */
export function getSwitchableModes(approvedRoles) {
  const roles = new Set(asRoles(approvedRoles));
  return ROLE_ORDER.filter((role) => roles.has(role)).map((role) => MODE_BY_ROLE[role]);
}

export function hasApprovedRole(approvedRoles, role) {
  if (typeof role !== "string") return false;
  return new Set(asRoles(approvedRoles)).has(role.trim().toLowerCase());
}

export function hasAdministratorAccess(approvedRoles) {
  return hasApprovedRole(approvedRoles, "admin");
}

export function roleForMode(mode) {
  return typeof mode === "string" ? ROLE_BY_MODE[mode.trim().toLowerCase()] || null : null;
}

export function isModeApproved(mode, approvedRoles) {
  const role = roleForMode(mode);
  return role !== null && hasApprovedRole(approvedRoles, role);
}

/**
 * Resolve a UI mode from current database-approved roles. A stored browser
 * preference is only a preference: it never grants a role.
 */
export function resolveActiveMode(approvedRoles, { requestedMode, storedMode } = {}) {
  const modes = getSwitchableModes(approvedRoles);
  if (typeof requestedMode === "string" && modes.includes(requestedMode)) return requestedMode;
  if (typeof storedMode === "string" && modes.includes(storedMode)) return storedMode;
  if (modes.includes("customer")) return "customer";
  return modes[0] || null;
}

export function activeModeStorageKey(userId) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw new TypeError("A signed-in user id is required to store an active mode.");
  }
  return ACCOUNT_MODE_KEY_PREFIX + userId.trim();
}

export function readActiveMode(storage, userId) {
  if (!storage || typeof storage.getItem !== "function" || !userId) return null;
  try {
    const value = storage.getItem(activeModeStorageKey(userId));
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export function writeActiveMode(storage, userId, mode, approvedRoles) {
  if (!isModeApproved(mode, approvedRoles)) {
    const error = new Error("This mode is not approved for your account.");
    error.code = "ROLE_NOT_APPROVED";
    throw error;
  }
  if (!storage || typeof storage.setItem !== "function") {
    const error = new Error("Your active mode could not be saved on this device.");
    error.code = "ROLE_STORAGE_UNAVAILABLE";
    throw error;
  }
  try {
    storage.setItem(activeModeStorageKey(userId), mode);
  } catch {
    const error = new Error("Your active mode could not be saved on this device.");
    error.code = "ROLE_STORAGE_UNAVAILABLE";
    throw error;
  }
  return mode;
}

export function resolveIdentityMode(identity, storage, requestedMode) {
  const roles = identity?.roles;
  const storedMode = readActiveMode(storage, identity?.user?.id);
  return resolveActiveMode(roles, { requestedMode, storedMode });
}
