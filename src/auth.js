import "./auth-presentation.css";
import { authStorage, errorMessage, getAppleProviderAvailability } from "./lib/supabase.js";
import { rememberSession as setRememberSession } from "./lib/auth-storage.mjs";
import { measurePasswordStrength } from "./password-strength.mjs";
import { getCampusOptions, getIdentity, applyForRole, normalizeNigerianPhone, safeRedirectTarget, saveOnboardingProgress } from "./services/identity.js";
import { POLICY_COPY } from "./legal.js";
import { UNIPORT_FACULTIES, UNIPORT_FACULTY_DEPARTMENTS } from "./data/uniport-academics.js";
import { renderPublicHome } from "./public-home.js";

const host = document.getElementById("app");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const readRememberPreference = () => {
  try { return window.localStorage.getItem("univery.auth.remember") === "true"; } catch { return false; }
};

const state = {
  screen: "login",
  campuses: [],
  campusError: "",
  message: "",
  messageKind: "info",
  busy: false,
  identity: null,
  values: { email: "", full_name: "", phone: "", password: "", confirm_password: "", remember_session: readRememberPreference() },
  avatarPreview: "",
  errors: {},
  visiblePasswords: {},
  verification: { email: "", resendAt: 0 },
  recoveryFlow: false,
  onboarding: null,
  onboardingErrors: {},
  policy: null
};

let supabaseClient;
let appleAvailability = null;
let appleCheck = null;
let appleCheckedAt = 0;
let activationPromise = null;
let authSubscription = null;
let resendTicker = null;
let suppressSignOutReload = false;
const PARTNER_INTENT_KEY = "univery.pending-partner-role";
const validPartnerRole = (role) => ["merchant", "rider", "influencer"].includes(role) ? role : "";
function pendingPartnerRole() {
  try {
    return validPartnerRole(new URLSearchParams(window.location.search || "").get("partner"))
      || validPartnerRole(window.sessionStorage.getItem(PARTNER_INTENT_KEY));
  } catch { return ""; }
}
function setPartnerIntent(role) {
  const pending = validPartnerRole(role);
  try {
    if (pending) window.sessionStorage.setItem(PARTNER_INTENT_KEY, pending);
    else window.sessionStorage.removeItem(PARTNER_INTENT_KEY);
  } catch {}
  try {
    const url = new URL(window.location.href);
    if (pending) url.searchParams.set("partner", pending);
    else url.searchParams.delete("partner");
    window.history.replaceState(null, "", url.href);
  } catch {}
}

window.UNIVERY_OPEN_AUTH = (screen = "login", requestedRole = "") => {
  if (state.busy || state.recoveryFlow) return;
  setPartnerIntent(requestedRole);
  clearSensitiveValues();
  state.visiblePasswords = {};
  state.errors = {};
  state.screen = screen === "register" ? "register" : "login";
  state.message = supabaseClient ? "" : "Account services are not connected yet. You can still explore the sample campus.";
  state.messageKind = supabaseClient ? "info" : "error";
  renderAuth();
};
window.UNIVERY_RETURN_TO_PREVIEW = () => startPreview();

function clearResendTicker() {
  if (resendTicker !== null) window.clearInterval(resendTicker);
  resendTicker = null;
}

function visualPanel() {
  return '<aside class="auth-visual" aria-label="Campus life near the University of Port Harcourt"><div class="auth-campus-photo" role="img" aria-label="Two young people in Lagos looking together at a smartphone"></div><div class="auth-visual-wash"></div><small class="auth-photo-credit">Photo by Francis Odeyemi · Unsplash</small><figure class="auth-campus-inset"><img src="/uniport-campus-library.jpg" alt="Donald E. U. Ekong Library at the University of Port Harcourt" loading="eager" decoding="async"><figcaption><span>UNIPORT · CHOBA</span><small>Library exterior · Wikimedia Commons · CC0</small></figcaption></figure><div class="auth-visual-copy"><span class="auth-visual-kicker">MADE FOR CAMPUS LIFE</span><p>Campus life,<br><strong>delivered.</strong></p><span>Everything your campus needs, in one place.</span></div></aside>';
}

function shell(content, screen = state.screen) {
  const appearance = '<div class="auth-appearance"><label class="univery-theme-control"><span aria-hidden="true">◐</span><select aria-label="Appearance" data-univery-theme-select>' + (window.UNIVERY_THEME?.optionsMarkup() || '<option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>') + '</select></label></div>';
  clearResendTicker();
  host.innerHTML = '<main class="auth-shell" data-auth-screen="' + escapeHtml(screen) + '"><section class="auth-card"><div class="auth-card-inner">' + appearance + content + '</div></section>' + visualPanel() + '</main>';
}

function brand() {
  return '<a class="auth-brand" href="/" aria-label="UNIVERY home">univery<span></span></a>';
}

function renderMissingConfiguration() {
  renderPublicHome();
}

function statusMessage(message = state.message, kind = state.messageKind) {
  if (!message) return "";
  return '<p class="auth-message" data-kind="' + escapeHtml(kind) + '" role="status" aria-live="polite">' + escapeHtml(message) + '</p>';
}

function fieldError(name, errors = state.errors) {
  const message = errors[name];
  return '<p class="auth-field-error" id="error-' + escapeHtml(name) + '" ' + (message ? '' : 'hidden') + '>' + escapeHtml(message || "") + '</p>';
}

function regularField({ name, label, type = "text", autocomplete = "off", placeholder = "", value = state.values[name] || "", required = true, maxlength = 254, inputmode = "" }) {
  const invalid = Boolean(state.errors[name]);
  return '<div class="auth-field"><label for="field-' + escapeHtml(name) + '">' + escapeHtml(label) + '</label><input id="field-' + escapeHtml(name) + '" name="' + escapeHtml(name) + '" type="' + escapeHtml(type) + '" autocomplete="' + escapeHtml(autocomplete) + '" maxlength="' + maxlength + '" placeholder="' + escapeHtml(placeholder) + '" value="' + escapeHtml(value) + '" ' + (inputmode ? 'inputmode="' + escapeHtml(inputmode) + '" ' : "") + (required ? "required " : "") + 'aria-invalid="' + invalid + '" aria-describedby="error-' + escapeHtml(name) + '">' + fieldError(name) + '</div>';
}

function passwordField(name, label, autocomplete, context = {}) {
  const invalid = Boolean(state.errors[name]);
  const shown = Boolean(state.visiblePasswords[name]);
  const placeholder = name === "password" ? "Enter your password" : "Re-enter your password";
  return '<div class="auth-field"><label for="field-' + name + '">' + label + '</label><div class="auth-input-wrap"><input id="field-' + name + '" name="' + name + '" type="' + (shown ? "text" : "password") + '" autocomplete="' + autocomplete + '" minlength="' + (name === "password" && state.screen === "login" ? "1" : "12") + '" maxlength="128" placeholder="' + placeholder + '" value="' + escapeHtml(state.values[name] || "") + '" required aria-invalid="' + invalid + '" aria-describedby="error-' + name + '"><button class="auth-reveal" type="button" data-action="toggle-password" data-field="' + name + '" aria-label="' + (shown ? "Hide" : "Show") + ' password" aria-pressed="' + shown + '">' + (shown ? "Hide" : "Show") + '</button></div>' + fieldError(name) + (name === "password" && ["register", "password"].includes(state.screen) ? passwordStrengthMarkup(context) : "") + '</div>';
}

function passwordStrengthMarkup(context) {
  const strength = measurePasswordStrength(state.values.password || "", context);
  return '<div class="password-strength" aria-live="polite"><div class="password-strength-heading"><span>Password strength</span><strong data-strength-label>' + escapeHtml(state.values.password ? strength.label : "Add a password") + '</strong></div><div class="password-strength-track" data-strength-meter role="meter" aria-label="Password strength" aria-valuemin="0" aria-valuemax="6" aria-valuenow="' + strength.score + '" aria-valuetext="' + escapeHtml(state.values.password ? strength.label : "No password entered") + '" data-score="' + strength.score + '"><span></span></div><ul class="password-rules">' + strength.requirements.map((rule) => '<li data-password-rule="' + rule.key + '" class="' + (rule.met ? "is-met" : "") + '"><span aria-hidden="true">' + (rule.met ? "✓" : "·") + '</span>' + escapeHtml(rule.label) + '</li>').join("") + '</ul></div>';
}

function policiesDialogMarkup() {
  return '<dialog class="policy-dialog" id="policy-dialog" aria-labelledby="policy-title-terms"><button class="policy-dialog-close" type="button" data-action="close-policy" aria-label="Close policy">×</button>' + Object.entries(POLICY_COPY).map(([key, policy]) => '<article data-policy-panel="' + key + '" hidden><span class="auth-eyebrow">' + escapeHtml(policy.version) + '</span><h2 id="policy-title-' + key + '" tabindex="-1">' + escapeHtml(policy.title) + '</h2><p>' + escapeHtml(policy.intro) + '</p>' + (policy.sections || []).map(([heading, paragraphs]) => '<section class="policy-document-section"><h3>' + escapeHtml(heading) + '</h3>' + paragraphs.map((paragraph) => '<p>' + escapeHtml(paragraph) + '</p>').join("") + '</section>').join("") + '<p class="policy-launch-note">' + escapeHtml(policy.launchNote || "") + '</p><button type="button" class="btn btn-secondary policy-done" data-action="close-policy">Close</button></article>').join("") + '</dialog>';
}

function tabMarkup() {
  const register = state.screen === "register";
  return '<div class="auth-tabs" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected="' + (!register) + '" tabindex="' + (!register ? "0" : "-1") + '" data-screen="login">Sign in</button><button type="button" role="tab" aria-selected="' + register + '" tabindex="' + (register ? "0" : "-1") + '" data-screen="register">Create account</button></div>';
}

function googleButton() {
  return '<button class="auth-google" type="button" data-action="google" ' + (state.busy ? "disabled" : "") + '><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.9 6-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.9 1.3-4.1 2.1-6.8 2.1-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.8 27.9a12 12 0 0 1 0-7.7V15H5.9a20 20 0 0 0 0 17.9l6.9-5z"/><path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3.1l5.8-5.8C34 5.9 29.5 4 24 4A20 20 0 0 0 5.9 15l6.9 5.2C14.4 15.5 18.8 12 24 12z"/></svg><span>Continue with Google</span></button>';
}


function appleButton() {
  const available = appleAvailability === true;
  return '<div class="auth-apple-provider"><button class="auth-apple" type="button" data-action="apple" aria-label="Continue with Apple" aria-describedby="apple-availability" ' + (!available || state.busy ? 'disabled' : '') + '><img class="apple-button-black" src="/apple-continue-black.png" alt="" width="375" height="50"><img class="apple-button-white" src="/apple-continue-white.png" alt="" width="375" height="50"></button><small id="apple-availability" class="auth-provider-note" role="status" ' + (available ? 'hidden' : '') + '>' + (appleAvailability === false ? 'Apple sign-in is not available yet.' : appleCheckedAt ? 'Apple sign-in could not be checked. Use email or Google.' : 'Checking Apple sign-in…') + '</small></div>';
}
function applyAppleAvailability() {
  const button = host.querySelector('[data-action="apple"]');
  const note = host.querySelector('#apple-availability');
  if (!button || !note) return;
  button.disabled = state.busy || appleAvailability !== true;
  note.hidden = appleAvailability === true;
  note.textContent = appleAvailability === false ? 'Apple sign-in is not available yet.' : appleAvailability === null ? 'Apple sign-in could not be checked. Use email or Google.' : '';
}
function refreshAppleAvailability() {
  if (Date.now() - appleCheckedAt < 120000) { applyAppleAvailability(); return; }
  if (appleCheck) return;
  appleCheck = getAppleProviderAvailability().then(value => {
    appleAvailability = value;
    appleCheckedAt = Date.now();
    applyAppleAvailability();
  }).finally(() => { appleCheck = null; });
}

function rememberCheckbox() {
  return '<label class="auth-check"><input type="checkbox" name="remember_session" ' + (state.values.remember_session ? "checked" : "") + '><span class="auth-checkmark" aria-hidden="true"></span><span>Keep me signed in on this device</span></label>';
}

function policyAcceptance() {
  return '<div class="auth-policy-consent"><label class="auth-check auth-policy-check"><input type="checkbox" name="accept_policies" ' + (state.values.accept_policies ? "checked" : "") + ' aria-invalid="' + Boolean(state.errors.accept_policies) + '" aria-describedby="error-accept_policies"><span class="auth-checkmark" aria-hidden="true"></span><span>I agree to UNIVERY’s Terms and acknowledge the Privacy Notice.</span></label><div class="auth-policy-links"><button type="button" class="auth-inline-link" data-policy="terms">Read the Terms</button><button type="button" class="auth-inline-link" data-policy="privacy">Read the Privacy Notice</button></div>' + fieldError("accept_policies") + '</div>';
}


const AVATAR_PENDING_KEY = "univery.pending-avatar.v1";
async function prepareAvatarData(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Please choose a photo under 5 MB.");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height, 640);
  const sx = (bitmap.width - side) / 2, sy = (bitmap.height - side) / 2;
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 512, 512); bitmap.close?.();
  return canvas.toDataURL("image/jpeg", 0.82);
}
function dataUrlToBlob(dataUrl) {
  const [meta, data] = dataUrl.split(",");
  const mime = meta.match(/data:([^;]+)/)?.[1] || "image/jpeg";
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
async function uploadAvatarData(userId, dataUrl) {
  if (!supabaseClient || !userId || !dataUrl) return null;
  const blob = dataUrlToBlob(dataUrl), path = userId + "/avatar.jpg";
  const { error: uploadError } = await supabaseClient.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: true });
  if (uploadError) throw uploadError;
  const { error: profileError } = await supabaseClient.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (profileError) throw profileError;
  return path;
}
function storePendingAvatar(user) {
  if (!state.avatarPreview) return;
  // An existing-email signup can return an obfuscated user with no identities.
  // Do not keep the selected photo for such a response.
  if (user?.id && Array.isArray(user.identities) && user.identities.length > 0) {
    try {
      localStorage.setItem(AVATAR_PENDING_KEY, JSON.stringify({
        userId: user.id, dataUrl: state.avatarPreview, expiresAt: Date.now() + 24 * 60 * 60 * 1000
      }));
    } catch {}
  }
  state.avatarPreview = "";
}
async function uploadPendingAvatar(userId) {
  if (!userId) return null;
  let pending;
  const key = AVATAR_PENDING_KEY;
  try {
    pending = JSON.parse(localStorage.getItem(key) || "null");
    if (!pending || !pending.userId || !Number.isFinite(pending.expiresAt) || pending.expiresAt < Date.now()
      || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/u.test(pending.dataUrl || "")) {
      localStorage.removeItem(key);
      return null;
    }
    if (pending.userId !== userId) return null;
  } catch {
    // Discard the old unbound raw data URL.
    try { localStorage.removeItem(key); } catch {}
    return null;
  }
  const path = await uploadAvatarData(userId, pending.dataUrl);
  try {
    if (JSON.parse(localStorage.getItem(key) || "null")?.userId === userId) localStorage.removeItem(key);
  } catch {}
  return path;
}
window.UNIVERY_UPLOAD_AVATAR = async (file) => {
  if (!state.identity?.user?.id) throw new Error("Sign in to update your profile photo.");
  const dataUrl = await prepareAvatarData(file);
  await uploadAvatarData(state.identity.user.id, dataUrl);
  state.identity = await getIdentity(supabaseClient, state.identity.user);
  window.UNIVERY_CONTEXT = { ...state.identity, preview: false };
  window.App?.setIdentity(window.UNIVERY_CONTEXT);
};

function renderMainAuth() {
  const register = state.screen === "register";
  const login = state.screen === "login";
  const recovery = state.screen === "recovery";
  const passwordReset = state.screen === "password";
  const title = register ? "Join your campus." : login ? "Welcome back." : recovery ? "Reset your password." : "Choose a new password.";
  const copy = register ? "Create an account to make more of campus life." : login ? "Sign in to continue to your campus." : recovery ? "We’ll send a secure reset link if an account is registered with that email." : "Choose a strong password you haven’t used before.";

  let fields = "";
  if (register) {
    fields = '<div class="auth-form-section"><span class="auth-form-section-label">Your details</span>' + regularField({ name: "full_name", label: "Full name", autocomplete: "name", placeholder: "Your name", maxlength: 120 })
      + regularField({ name: "email", label: "Email address", type: "email", autocomplete: "email", placeholder: "you@example.com" })
      + regularField({ name: "phone", label: "Nigerian phone number", type: "tel", autocomplete: "tel", inputmode: "tel", placeholder: "0801 234 5678", maxlength: 18 })
      + '<div class="auth-avatar-field"><label for="register-avatar"><span class="auth-avatar-preview" id="auth-avatar-preview">' + (state.avatarPreview ? '<img src="' + state.avatarPreview + '" alt="Selected profile photo">' : '<span>＋</span>') + '</span><span><strong>Profile photo <small>Optional</small></strong><small>Choose a clear photo of yourself. JPG, PNG or WebP · max 5 MB</small></span></label><input id="register-avatar" name="avatar_file" type="file" accept="image/jpeg,image/png,image/webp" class="auth-avatar-input"><p class="auth-field-error" id="error-avatar" hidden></p></div>'
      + '</div><div class="auth-form-section"><span class="auth-form-section-label">Secure your account</span>' + passwordField("password", "Password", "new-password", { name: state.values.full_name, email: state.values.email })
      + passwordField("confirm_password", "Confirm password", "new-password", { name: state.values.full_name, email: state.values.email })
      + '</div>' + rememberCheckbox()
      + policyAcceptance();
  } else if (login) {
    fields = regularField({ name: "email", label: "Email address", type: "email", autocomplete: "email", placeholder: "you@example.com" })
      + passwordField("password", "Password", "current-password")
      + rememberCheckbox();
  } else if (recovery) {
    fields = regularField({ name: "email", label: "Email address", type: "email", autocomplete: "email", placeholder: "you@example.com" });
  } else if (passwordReset) {
    fields = passwordField("password", "New password", "new-password", { name: state.values.full_name, email: state.values.email })
      + passwordField("confirm_password", "Confirm new password", "new-password", { name: state.values.full_name, email: state.values.email });
  }

  const submitLabel = state.busy ? "Please wait…" : register ? "Create account" : login ? "Sign in" : recovery ? "Send reset link" : "Update password";
  const authUnavailable = !supabaseClient;
  const secondary = login
    ? '<button class="auth-link" type="button" data-screen="recovery">Forgot password?</button>'
    : '<button class="auth-link" type="button" data-screen="login">Back to sign in</button>';
  const previewLink = !recovery && !passwordReset
    ? '<button class="auth-link auth-preview-link" type="button" data-action="return-preview">Back to UNIVERY home</button>'
    : "";
  const configNotice = authUnavailable
    ? '<div class="auth-config-note" role="status"><strong>Account services are not connected yet.</strong><span>You can still explore the sample campus. Sign-in and registration will be available when account services are configured.</span></div>'
    : "";

  shell(brand() + '<span class="auth-eyebrow">CAMPUS LIFE, MADE EASIER</span><h1>' + title + '</h1><p class="auth-copy">' + copy + '</p>'
    + configNotice
    + (!recovery && !passwordReset ? tabMarkup() : "")
    + '<form id="auth-form" class="auth-form" novalidate>' + fields + statusMessage()
    + (state.campusError ? '<div class="auth-inline-error" role="alert">' + escapeHtml(state.campusError) + '<button type="button" class="auth-link" data-action="retry-campuses">Try again</button></div>' : "")
    + '<button class="btn btn-lime auth-submit" type="submit" ' + (state.busy || authUnavailable ? "disabled" : "") + '>' + submitLabel + '<span aria-hidden="true">→</span></button></form>'
    + (!recovery && !passwordReset && !authUnavailable ? '<div class="auth-divider"><span>or</span></div>' + googleButton() + appleButton() : "")
    + secondary
    + previewLink
    + '<small class="auth-footnote">' + (register ? 'Your account is protected and your data stays private.' : 'Sign-in sessions stay on this device according to your session preference.') + '</small>'
    + policiesDialogMarkup(), state.screen);
  wireAuthForm();
}

function renderLoading(title = "Opening your campus", copy = "Checking your account and approved access.") {
  shell('<div class="auth-loading-content" role="status" aria-live="polite">' + brand() + '<div class="auth-loading-emblem" aria-hidden="true"><span class="auth-loading-ring"></span><span class="auth-loading-mark">U</span></div><span class="auth-eyebrow">UNIVERY ACCOUNT</span><h1>' + escapeHtml(title) + '</h1><p class="auth-copy">' + escapeHtml(copy) + '</p><div class="auth-loading-progress" aria-hidden="true"><span></span></div></div>', "loading");
}

function renderVerification() {
  const remaining = Math.max(0, Math.ceil((state.verification.resendAt - Date.now()) / 1000));
  const resendText = remaining ? "Resend available in " + remaining + "s" : "Resend verification email";
  shell(brand() + '<span class="auth-success-mark" aria-hidden="true">✓</span><span class="auth-eyebrow">CHECK YOUR INBOX</span><h1>One last step<br>to get started.</h1><p class="auth-copy">If this address is eligible for a new account, a verification link should arrive at <strong class="auth-email-highlight">' + escapeHtml(state.verification.email) + '</strong>. Open it to confirm your email, then sign in to finish setting up your campus.</p>'
    + statusMessage()
    + '<div class="verification-actions"><button class="btn btn-lime auth-submit" type="button" data-action="resend" ' + (state.busy || remaining ? "disabled" : "") + '>' + resendText + '</button><button class="auth-link" type="button" data-action="change-email">Use a different email</button><button class="auth-link" type="button" data-action="back-login">Back to sign in</button></div>'
    + '<small class="auth-footnote">Verification links can only be used once. Check your spam folder if the message is not in your inbox.</small>', "verification");
  host.querySelector('[data-action="resend"]')?.addEventListener("click", resendVerification);
  host.querySelector('[data-action="change-email"]')?.addEventListener("click", () => changeScreen("register"));
  host.querySelector('[data-action="back-login"]')?.addEventListener("click", () => changeScreen("login"));
  if (remaining) {
    resendTicker = window.setInterval(() => {
      if (state.screen !== "verification") return clearResendTicker();
      const button = host.querySelector('[data-action="resend"]');
      if (!button) return clearResendTicker();
      const seconds = Math.max(0, Math.ceil((state.verification.resendAt - Date.now()) / 1000));
      button.disabled = state.busy || seconds > 0;
      button.textContent = seconds ? "Resend available in " + seconds + "s" : "Resend verification email";
      if (!seconds) clearResendTicker();
    }, 1000);
  }
}

function renderRecoverySent() {
  shell(brand() + '<span class="auth-success-mark" aria-hidden="true">✓</span><span class="auth-eyebrow">RECOVERY REQUEST RECEIVED</span><h1>Check your inbox.</h1><p class="auth-copy">If an account is registered with <strong class="auth-email-highlight">' + escapeHtml(state.values.email || "that address") + '</strong>, Supabase will send a password reset link. For your security, this page does not confirm whether the account exists.</p>' + statusMessage() + '<button class="btn btn-lime auth-submit" type="button" data-action="back-login">Return to sign in <span aria-hidden="true">→</span></button><small class="auth-footnote">The link opens a secure page where you can choose a new password.</small>', "recovery-sent");
  host.querySelector('[data-action="back-login"]')?.addEventListener("click", () => changeScreen("login"));
}

function renderProfileError() {
  shell(brand() + '<span class="auth-eyebrow">ACCOUNT SETUP</span><h1>We could not load<br>your campus profile.</h1><p class="auth-copy">' + escapeHtml(state.message) + '</p><button class="btn btn-secondary auth-submit" type="button" data-action="signout">Return to sign in</button><small class="auth-footnote">If this continues, contact UNIVERY support and we’ll help restore your account access.</small>', "profile-error");
  host.querySelector('[data-action="signout"]').addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut({ scope: "local" });
    if (error) {
      state.message = errorMessage(error);
      renderProfileError();
    }
  });
}

function renderSuspended() {
  shell(brand() + '<span class="auth-eyebrow">ACCOUNT ACCESS</span><h1>Your account<br>is paused.</h1><p class="auth-copy">Sign-in access has been paused for this UNIVERY account. Contact UNIVERY support if you think this is a mistake.</p>' + statusMessage() + '<button class="btn btn-secondary auth-submit" type="button" data-action="signout">Return to sign in</button><small class="auth-footnote">Your session will be cleared on this device.</small>', "suspended");
  host.querySelector('[data-action="signout"]')?.addEventListener("click", async () => {
    suppressSignOutReload = true;
    try {
      const { error } = await supabaseClient.auth.signOut({ scope: "local" });
      if (error) throw error;
      changeScreen("login");
    } catch (error) {
      state.message = errorMessage(error);
      state.messageKind = "error";
      renderSuspended();
    } finally {
      suppressSignOutReload = false;
    }
  });
}

const PREFERENCES = [
  ["food", "Food & dining", "Meals, snacks and cafés"],
  ["drinks", "Drinks", "Cold drinks and quick stops"],
  ["groceries", "Groceries", "Everyday campus essentials"],
  ["services", "Campus services", "Laundry, errands and help"],
  ["parcels", "Parcels", "Move things around campus"]
];

function universityOptions() {
  const universities = new Map(state.campuses.map((campus) => [campus.university_id, campus.universityName]));
  return Array.from(universities.entries()).sort((a, b) => a[1].localeCompare(b[1]));
}

function renderOnboarding() {
  if (!state.onboarding) {
    renderLoading("Preparing your campus setup", "Loading your profile and active campus options.");
    return;
  }
  const onboarding = state.onboarding;
  const isStudent = onboarding.affiliationType === "student";
  const isNonStudent = ["staff","visitor","other"].includes(onboarding.affiliationType);
  const step = onboarding.step;
  const universities = universityOptions();
  const selectedCampus = state.campuses.find((campus) => campus.id === onboarding.campusId);
  const selectedUniversityId = onboarding.universityId || selectedCampus?.university_id || "";
  onboarding.universityId = selectedUniversityId;
  const campusChoices = state.campuses.filter((campus) => campus.university_id === selectedUniversityId);
  const progress = '<ol class="onboarding-progress" aria-label="Account setup steps">' + [1, 2, 3].map((number) => '<li class="' + (number === step ? "is-current" : number < step ? "is-complete" : "") + '" aria-current="' + (number === step ? "step" : "false") + '"><span>' + (number < step ? "✓" : number) + '</span><small>' + ["Your campus", "What you like", "All set"][number - 1] + '</small></li>').join("") + '</ol>';

  let content;
  if (step === 1) {
    const errors = state.onboardingErrors;
    content = '<span class="auth-eyebrow">WELCOME TO UNIVERY · 01 / 03</span><h1>Let’s find<br>your campus.</h1><p class="auth-copy">Confirm your name and choose the university community you call home.</p><form id="onboarding-form" class="auth-form" novalidate>'
      + '<div class="auth-field"><label for="onboarding-name">Your name</label><input id="onboarding-name" name="full_name" autocomplete="name" maxlength="120" value="' + escapeHtml(onboarding.fullName) + '" required aria-invalid="' + Boolean(errors.full_name) + '" aria-describedby="onboarding-error-name"><p class="auth-field-error" id="onboarding-error-name" ' + (errors.full_name ? '' : 'hidden') + '>' + escapeHtml(errors.full_name || "") + '</p></div>'
      + '<div class="auth-field"><label for="onboarding-phone">Nigerian phone number</label><input id="onboarding-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="18" placeholder="0801 234 5678" value="' + escapeHtml(onboarding.phone || "") + '" required aria-invalid="' + Boolean(errors.phone) + '" aria-describedby="error-phone">' + fieldError("phone", errors) + '</div>'
      + '<div class="auth-field"><label for="onboarding-university">University</label><select id="onboarding-university" name="university_id" required aria-invalid="' + Boolean(errors.university_id) + '"><option value="">Choose your university</option>' + universities.map(([id, name]) => '<option value="' + escapeHtml(id) + '" ' + (selectedUniversityId === id ? "selected" : "") + '>' + escapeHtml(name) + '</option>').join("") + '</select>' + fieldError("university_id", errors) + '</div>'
      + '<div class="auth-field"><label for="onboarding-campus">Campus / location</label><select id="onboarding-campus" name="campus_id" required ' + (selectedUniversityId ? "" : "disabled") + ' aria-invalid="' + Boolean(errors.campus_id) + '><option value="">' + (selectedUniversityId ? "Choose your campus" : "Choose university first") + '</option>' + campusChoices.map((campus) => '<option value="' + escapeHtml(campus.id) + '" ' + (onboarding.campusId === campus.id ? "selected" : "") + '>' + escapeHtml(campus.name) + '</option>').join("") + '</select>' + fieldError("campus_id", errors) + '</div>'
      + '<fieldset class="auth-field auth-student-choice"><legend>Are you a student?</legend><div class="auth-choice-grid" role="radiogroup" aria-label="Student status"><label class="auth-choice-card ' + (onboarding.affiliationType === "student" ? "is-selected" : "") + '"><input type="radio" name="account_type" value="student" ' + (onboarding.affiliationType === "student" ? "checked" : "") + '><span><strong>I’m a student</strong><small>Register with your matric number</small></span></label><label class="auth-choice-card ' + (isNonStudent ? "is-selected" : "") + '"><input type="radio" name="account_type" value="non_student" ' + (isNonStudent ? "checked" : "") + '><span><strong>I’m not a student</strong><small>Continue without a matric number</small></span></label></div></fieldset>' + fieldError("affiliation_type", errors)
      + (isNonStudent ? '<div class="auth-field"><label for="onboarding-affiliation">How are you connected to the university?</label><select id="onboarding-affiliation" name="nonstudent_affiliation"><option value="visitor" ' + (onboarding.affiliationType === "visitor" ? "selected" : "") + '>Visitor / local community</option><option value="staff" ' + (onboarding.affiliationType === "staff" ? "selected" : "") + '>University staff</option><option value="other" ' + (onboarding.affiliationType === "other" ? "selected" : "") + '>Other</option></select></div>' + (onboarding.affiliationType === "staff" ? '<div class="auth-field"><label for="onboarding-department">Department</label><input id="onboarding-department" name="department" required maxlength="120" value="' + escapeHtml(onboarding.department || "") + '" placeholder="Your department" aria-invalid="' + Boolean(errors.department) + '" aria-describedby="error-department">' + fieldError("department", errors) + '</div>' : '') : isStudent ? regularField({name:"matric_number",label:"Matriculation number",placeholder:"e.g. U2025/5720076",required:true,maxlength:80,value:onboarding.matricNumber}) + '<div class="auth-field"><label for="onboarding-faculty">Faculty / School</label><select id="onboarding-faculty" name="faculty" required><option value="">Choose your faculty</option>' + UNIPORT_FACULTIES.map((faculty) => '<option value="' + escapeHtml(faculty) + '" ' + (onboarding.faculty === faculty ? "selected" : "") + '>' + escapeHtml(faculty) + '</option>').join("") + '</select>' + fieldError("faculty", errors) + '</div><div class="auth-field"><label for="onboarding-department">Department</label><select id="onboarding-department" name="department" required ' + (onboarding.faculty ? "" : "disabled") + '><option value="">' + (onboarding.faculty ? "Choose your department" : "Choose faculty first") + '</option>' + (UNIPORT_FACULTY_DEPARTMENTS[onboarding.faculty] || []).map((department) => '<option value="' + escapeHtml(department) + '" ' + (onboarding.department === department ? "selected" : "") + '>' + escapeHtml(department) + '</option>').join("") + '</select>' + fieldError("department", errors) + '</div><div class="auth-field"><label for="onboarding-level">Current level / year</label><select id="onboarding-level" name="academic_level" required aria-invalid="' + Boolean(errors.academic_level) + '" aria-describedby="error-academic_level"><option value="">Choose level</option>' + ["100 Level","200 Level","300 Level","400 Level","500 Level","600 Level","700 Level","Postgraduate","Other"].map((level) => '<option value="' + escapeHtml(level) + '" ' + (onboarding.academicLevel === level ? "selected" : "") + '>' + escapeHtml(level) + '</option>').join("") + '</select>' + fieldError("academic_level", errors) + '</div>' : '')
      + statusMessage() + (state.campusError ? '<div class="auth-inline-error" role="alert">' + escapeHtml(state.campusError) + '<button type="button" class="auth-link" data-action="retry-campuses">Try loading campus choices again</button></div>' : '') + '<button class="btn btn-lime auth-submit" type="submit" ' + (state.busy || !state.campuses.length ? "disabled" : "") + '>' + (state.busy ? "Saving…" : "Continue") + '<span aria-hidden="true">→</span></button>'
      + (!state.campuses.length ? '<p class="auth-inline-error" role="alert">Campus choices are temporarily unavailable. Please try again shortly.</p>' : "") + '</form>';
  } else if (step === 2) {
    content = '<span class="auth-eyebrow">MAKE IT YOURS · 02 / 03</span><h1>What would<br>help most?</h1><p class="auth-copy">Pick a few campus essentials. You can change these any time.</p><form id="onboarding-form" class="auth-form" novalidate><div class="preference-grid" role="group" aria-label="Campus interests">' + PREFERENCES.map(([key, title, description]) => '<label class="preference-card ' + (onboarding.preferences.includes(key) ? "is-selected" : "") + '"><input type="checkbox" name="preference" value="' + key + '" ' + (onboarding.preferences.includes(key) ? "checked" : "") + '><span class="preference-mark" aria-hidden="true">' + (onboarding.preferences.includes(key) ? "✓" : "+") + '</span><strong>' + title + '</strong><small>' + description + '</small></label>').join("") + '</div>' + statusMessage() + '<div class="auth-button-row"><button class="btn btn-secondary" type="button" data-onboarding-action="back">Back</button><button class="btn btn-lime auth-submit" type="submit" ' + (state.busy ? "disabled" : "") + '>' + (state.busy ? "Saving…" : "Continue") + '<span aria-hidden="true">→</span></button></div></form>';
  } else {
    const campusLabel = selectedCampus ? selectedCampus.name + " · " + selectedCampus.universityName : "Campus not selected";
    const accepted = Boolean(onboarding.acceptPolicies);
    content = '<span class="auth-eyebrow">READY WHEN YOU ARE · 03 / 03</span><h1>You’re almost<br>there.</h1><p class="auth-copy">Check your details, then step into your campus.</p><div class="onboarding-summary"><span class="summary-icon" aria-hidden="true">U</span><div><small>YOUR NAME</small><strong>' + escapeHtml(onboarding.fullName || "Add your name") + '</strong></div><div><small>YOUR CAMPUS</small><strong>' + escapeHtml(campusLabel) + '</strong></div><div><small>YOUR PICKS</small><strong>' + escapeHtml(onboarding.preferences.length ? onboarding.preferences.map((key) => PREFERENCES.find((item) => item[0] === key)?.[1]).filter(Boolean).join(", ") : "Explore everything") + '</strong></div></div><form id="onboarding-form" class="auth-form" novalidate>'
      + '<div class="auth-policy-consent"><label class="auth-check auth-policy-check"><input type="checkbox" name="accept_policies" ' + (accepted ? "checked" : "") + ' aria-invalid="' + Boolean(state.onboardingErrors.accept_policies) + '" aria-describedby="onboarding-error-policy"><span class="auth-checkmark" aria-hidden="true"></span><span>I agree to UNIVERY’s Terms and acknowledge the Privacy Notice.</span></label><div class="auth-policy-links"><button type="button" class="auth-inline-link" data-policy="terms">Read the Terms</button><button type="button" class="auth-inline-link" data-policy="privacy">Read the Privacy Notice</button></div><p class="auth-field-error" id="onboarding-error-policy" ' + (state.onboardingErrors.accept_policies ? '' : 'hidden') + '>' + escapeHtml(state.onboardingErrors.accept_policies || "") + '</p></div>'
      + statusMessage() + '<div class="auth-button-row"><button class="btn btn-secondary" type="button" data-onboarding-action="back">Back</button><button class="btn btn-lime auth-submit" type="submit" ' + (state.busy ? "disabled" : "") + '>' + (state.busy ? "Finishing…" : "Enter UNIVERY") + '<span aria-hidden="true">→</span></button></div></form>';
  }

  shell(brand() + progress + content + '<small class="auth-footnote">Your account starts in customer mode. Partner roles are requested separately and require approval.</small>' + policiesDialogMarkup(), "onboarding");
  wireOnboardingForm();
}

function renderAuth() {
  if (state.screen === "loading") return renderLoading();
  if (state.screen === "onboarding") return renderOnboarding();
  if (state.screen === "verification") return renderVerification();
  if (state.screen === "recovery-sent") return renderRecoverySent();
  if (state.screen === "profile-error") return renderProfileError();
  if (state.screen === "suspended") return renderSuspended();
  return renderMainAuth();
}

function clearSensitiveValues() {
  state.values.password = "";
  state.values.confirm_password = "";
}

function changeScreen(screen) {
  if (state.busy) return;
  clearResendTicker();
  const retained = {
    email: state.values.email || state.verification.email || "",
    full_name: state.values.full_name || "",
    phone: state.values.phone || "",
    remember_session: Boolean(state.values.remember_session)
  };
  state.values = { ...retained, password: "", confirm_password: "", accept_policies: false };
  state.errors = {};
  state.visiblePasswords = {};
  if (screen !== "register") state.avatarPreview = "";
  state.message = "";
  state.messageKind = "info";
  state.screen = screen;
  state.recoveryFlow = screen === "password";
  renderAuth();
  const target = host.querySelector(screen === "register" ? '[name="full_name"]' : '[name="email"]');
  target?.focus();
}

function wirePolicyDialog() {
  const dialog = host.querySelector("#policy-dialog");
  if (!dialog) return;
  host.querySelectorAll("[data-policy]").forEach((button) => button.addEventListener("click", () => {
    const selected = button.dataset.policy;
    dialog.querySelectorAll("[data-policy-panel]").forEach((panel) => { panel.hidden = panel.dataset.policyPanel !== selected; });
    dialog.setAttribute("aria-labelledby", "policy-title-" + selected);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.querySelector("[data-policy-panel='" + selected + "'] h2")?.focus();
  }));
  dialog.querySelectorAll('[data-action="close-policy"]').forEach((button) => button.addEventListener("click", () => {
    if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open");
  }));
}

function wireAuthForm() {
  host.querySelectorAll("[data-screen]").forEach((button) => button.addEventListener("click", async () => {
    if (state.busy) return;
    if (state.recoveryFlow && button.dataset.screen === "login") {
      state.busy = true;
      suppressSignOutReload = true;
      try {
        const { error } = await supabaseClient.auth.signOut({ scope: "local" });
        if (error) throw error;
        state.recoveryFlow = false;
        state.busy = false;
        changeScreen("login");
      } catch (error) {
        state.busy = false;
        state.message = mapAuthError(error);
        state.messageKind = "error";
        renderAuth();
      } finally { suppressSignOutReload = false; }
      return;
    }
    changeScreen(button.dataset.screen);
  }));
  host.querySelectorAll('[data-action="toggle-password"]').forEach((button) => button.addEventListener("click", () => {
    const input = host.querySelector('[name="' + button.dataset.field + '"]');
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-label", (show ? "Hide" : "Show") + " password");
    button.setAttribute("aria-pressed", String(show));
    input.focus();
  }));
  host.querySelector('[data-action="google"]')?.addEventListener("click", startGoogleSignIn);
  const apple = host.querySelector('[data-action="apple"]');
  if (apple) { apple.addEventListener("click", startAppleSignIn); refreshAppleAvailability(); }
  host.querySelector('[data-action="retry-campuses"]')?.addEventListener("click", loadCampuses);
  host.querySelector('[data-action="return-preview"]')?.addEventListener("click", startPreview);
  host.querySelector("#auth-form")?.addEventListener("input", handleAuthInput);
  host.querySelector("#register-avatar")?.addEventListener("change", handleAvatarSelection);
  host.querySelector("#auth-form")?.addEventListener("change", handleAuthInput);
  host.querySelector("#auth-form")?.addEventListener("submit", handleSubmit);
  wirePolicyDialog();
}

function updatePasswordPresentation(form) {
  const password = form.querySelector('[name="password"]');
  const confirm = form.querySelector('[name="confirm_password"]');
  if (password && ["register", "password"].includes(state.screen)) {
    const strength = measurePasswordStrength(password.value, { name: state.values.full_name, email: state.values.email });
    const meter = form.querySelector("[data-strength-meter]");
    const label = form.querySelector("[data-strength-label]");
    if (meter) {
      meter.dataset.score = String(strength.score);
      meter.setAttribute("aria-valuenow", String(strength.score));
      meter.setAttribute("aria-valuetext", password.value ? strength.label : "No password entered");
    }
    if (label) label.textContent = password.value ? strength.label : "Add a password";
    strength.requirements.forEach((rule) => {
      const item = form.querySelector('[data-password-rule="' + rule.key + '"]');
      if (item) {
        item.classList.toggle("is-met", rule.met);
        const mark = item.querySelector("span");
        if (mark) mark.textContent = rule.met ? "✓" : "·";
      }
    });
    if (state.errors.password && strength.acceptable) {
      state.errors.password = "";
      const error = form.querySelector("#error-password");
      if (error) { error.textContent = ""; error.hidden = true; }
      password.setAttribute("aria-invalid", "false");
    }
  }
  if (confirm && confirm.value) {
    const mismatch = confirm.value !== (password?.value || "");
    const error = form.querySelector("#error-confirm_password");
    if (mismatch) {
      if (error) { error.textContent = "Passwords do not match."; error.hidden = false; }
      confirm.setAttribute("aria-invalid", "true");
    } else {
      if (error) { error.textContent = ""; error.hidden = true; }
      confirm.setAttribute("aria-invalid", "false");
    }
  }
}

async function handleAvatarSelection(event) {
  const input = event.target;
  const file = input.files?.[0]; if (!file) return;
  try {
    const dataUrl = await prepareAvatarData(file);
    if (!input.isConnected || state.screen !== "register" || state.busy || input.files?.[0] !== file) return;
    state.avatarPreview = dataUrl;
    const preview = host.querySelector("#auth-avatar-preview");
    if (preview) preview.innerHTML = '<img src="' + dataUrl + '" alt="Selected profile photo">';
    const error = host.querySelector("#error-avatar"); if (error) error.hidden = true;
  } catch (error) {
    const box = host.querySelector("#error-avatar"); if (box) { box.textContent = error.message; box.hidden = false; }
    event.target.value = "";
  }
}

function handleAuthInput(event) {
  const target = event.target;
  if (!target?.name) return;
  if (target.type === "checkbox") state.values[target.name] = target.checked;
  else state.values[target.name] = target.value;
  if (state.errors[target.name]) {
    delete state.errors[target.name];
    const error = host.querySelector("#error-" + target.name);
    if (error) { error.textContent = ""; error.hidden = true; }
    target.setAttribute("aria-invalid", "false");
  }
  if (["password", "confirm_password", "full_name", "email"].includes(target.name)) updatePasswordPresentation(target.form);
}

function validateAuth(values) {
  const errors = {};
  const email = String(values.email || "").trim();
  if (state.screen !== "password") {
    if (!email) errors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email)) errors.email = "Enter a valid email address.";
  }

  if (state.screen === "login" && !values.password) errors.password = "Enter your password.";
  if (state.screen === "register") {
    const fullName = String(values.full_name || "").trim();
    if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Enter a name between 2 and 120 characters.";
    if (!normalizeNigerianPhone(values.phone)) errors.phone = "Enter a valid Nigerian mobile number, such as 0801 234 5678.";
    const strength = measurePasswordStrength(values.password, { name: fullName, email });
    if (!strength.acceptable) errors.password = "Meet each password requirement before continuing.";
    if (values.password !== values.confirm_password) errors.confirm_password = "Passwords do not match.";
    if (!values.accept_policies) errors.accept_policies = "Please agree to the Terms and acknowledge the Privacy Notice.";
  }
  if (state.screen === "password") {
    if (!measurePasswordStrength(values.password, { email }).acceptable) errors.password = "Meet each password requirement before continuing.";
    if (values.password !== values.confirm_password) errors.confirm_password = "Passwords do not match.";
  }
  return errors;
}

function validateAuthErrors(errors) {
  state.errors = errors;
  renderAuth();
  const first = Object.keys(errors)[0];
  if (first) host.querySelector('[name="' + first + '"]')?.focus();
}

function intendedRedirectTarget() {
  const params = new URLSearchParams(window.location.search || "");
  return safeRedirectTarget(params.get("next") || params.get("returnTo"), window.location.origin);
}

function signupReferralFromUrl() {
  const params = new URLSearchParams(window.location.search || "");
  const code = String(params.get("ref") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  // New accounts start as customers. Merchant and rider roles require their
  // separate detail forms and approval, so signup attribution stays customer-only.
  return { code, role: "customer" };
}
function redirectUrl() {
  const callback = new URL(window.location.pathname, window.location.origin);
  const target = intendedRedirectTarget();
  if (target) callback.searchParams.set("next", target);
  const partner = pendingPartnerRole();
  if (partner) callback.searchParams.set("partner", partner);
  const referral = signupReferralFromUrl();
  if (referral.code) {
    callback.searchParams.set("ref", referral.code);
    callback.searchParams.set("role", referral.role);
  }
  return callback.href;
}

function mapAuthError(error, provider = "google") {
  const message = String(error?.message || "");
  if (/invalid login credentials|user not found/i.test(message)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(message)) return "Verify your email before signing in. Use the verification link we sent.";
  if (/unsupported provider|provider.*not enabled|oauth.*not enabled/i.test(message)) return (provider === "apple" ? "Apple" : "Google") + " sign-in is not enabled for this Supabase project yet. Email sign-in is available.";
  if (/banned|disabled|suspended/i.test(message)) return "This account is currently unavailable. Contact UNIVERY support for help.";
  if (/profiles_matric_unique_per_university|duplicate key.*matric_number/i.test(message)) return "That matriculation number is already registered for this university. Check it or sign in to your existing account.";
  if (/weak password|password.*weak/i.test(message)) return "Choose a stronger password that meets each requirement.";
  return errorMessage(error);
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!supabaseClient) { state.message = "UNIVERY account services are not connected. Please refresh shortly."; state.messageKind = "error"; renderAuth(); return; }
  if (state.busy) return;
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  values.remember_session = event.currentTarget.querySelector('[name="remember_session"]')?.checked ?? state.values.remember_session;
  values.accept_policies = Boolean(event.currentTarget.querySelector('[name="accept_policies"]')?.checked);
  delete values.avatar_file;
  state.values = { ...state.values, ...values, email: String(values.email ?? state.values.email ?? "").trim() };
  if (state.screen === "register") state.values.phone = normalizeNigerianPhone(state.values.phone) || String(state.values.phone || "").trim();
  const errors = validateAuth(state.values);
  if (Object.keys(errors).length) return validateAuthErrors(errors);

  const submittedPassword = state.values.password;
  clearSensitiveValues();
  state.visiblePasswords = {};
  state.busy = true;
  state.message = "";
  renderAuth();
  try {
    if (state.screen === "login") {
      setRememberSession(authStorage, state.values.remember_session);
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email: state.values.email, password: submittedPassword });
      if (error) throw error;
      clearSensitiveValues();
      await activate(data.user);
      return;
    }
    if (state.screen === "register") {
      setRememberSession(authStorage, state.values.remember_session);
      const { data, error } = await supabaseClient.auth.signUp({
        email: state.values.email,
        password: submittedPassword,
        options: {
          emailRedirectTo: redirectUrl(),
          data: {
            full_name: String(state.values.full_name).trim(),
            phone: normalizeNigerianPhone(state.values.phone),
            univery_referral_code: signupReferralFromUrl().code || null,
            univery_referral_role: signupReferralFromUrl().role
          }
        }
      });
      if (error) throw error;
      clearSensitiveValues();
      storePendingAvatar(data.user);
      if (data.session && data.user) {
        await activate(data.user);
        return;
      }
      state.verification = {
        email: state.values.email,
        resendAt: Date.now() + 60000
      };
      state.busy = false;
      state.screen = "verification";
      state.message = "If this address is eligible for a new account, a verification link should arrive shortly.";
      state.messageKind = "success";
      renderAuth();
      return;
    }
    if (state.screen === "recovery") {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(state.values.email, { redirectTo: redirectUrl() });
      if (error) throw error;
      state.screen = "recovery-sent";
      state.message = "Your recovery request was accepted.";
      state.messageKind = "success";
      renderAuth();
      return;
    }
    if (state.screen === "password") {
      const { data, error } = await supabaseClient.auth.updateUser({ password: submittedPassword });
      if (error) throw error;
      clearSensitiveValues();
      state.recoveryFlow = false;
      if (data.user) {
        state.message = "Your password was updated.";
        await activate(data.user);
      } else {
        state.busy = false;
        changeScreen("login");
        state.message = "Your password was updated. Sign in with your new password.";
        state.messageKind = "success";
        renderAuth();
      }
      return;
    }
  } catch (error) {
    if (state.screen === "register" && /already registered|user exists|duplicate/i.test(String(error?.message || ""))) {
      state.verification.email = state.values.email;
      state.verification.resendAt = Date.now() + 60000;
      state.screen = "verification";
      state.message = "If this address is eligible for a new account, a verification link should arrive shortly.";
      state.messageKind = "success";
      clearSensitiveValues();
      state.busy = false;
      renderVerification();
      return;
    }
    state.busy = false;
    clearSensitiveValues();
    state.visiblePasswords = {};
    state.message = mapAuthError(error);
    state.messageKind = "error";
    renderAuth();
  } finally {
    state.busy = false;
    if (["login", "register", "recovery", "password"].includes(state.screen)) renderAuth();
  }
}

async function startGoogleSignIn() {
  if (!supabaseClient) { state.message = "UNIVERY account services are not connected. Please refresh shortly."; state.messageKind = "error"; renderAuth(); return; }
  if (state.busy) return;
  state.busy = true;
  state.message = "";
  renderAuth();
  try {
    setRememberSession(authStorage, Boolean(state.values.remember_session));
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl() }
    });
    if (error) throw error;
  } catch (error) {
    state.busy = false;
    state.message = mapAuthError(error);
    state.messageKind = "error";
    renderAuth();
  }
}


async function startAppleSignIn() {
  if (!supabaseClient || appleAvailability !== true || state.busy) return;
  state.busy = true;
  state.message = "";
  renderAuth();
  try {
    setRememberSession(authStorage, Boolean(state.values.remember_session));
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: redirectUrl() }
    });
    if (error) throw error;
  } catch (error) {
    if (/unsupported provider|provider.*not enabled|oauth.*not enabled/i.test(String(error?.message || ""))) {
      appleAvailability = false;
      appleCheckedAt = Date.now();
    }
    state.busy = false;
    state.message = mapAuthError(error, "apple");
    state.messageKind = "error";
    renderAuth();
  }
}

async function resendVerification() {
  if (!supabaseClient || state.busy || Date.now() < state.verification.resendAt) return;
  state.busy = true;
  state.message = "";
  renderVerification();
  try {
    const { error } = await supabaseClient.auth.resend({
      type: "signup",
      email: state.verification.email,
      options: { emailRedirectTo: redirectUrl() }
    });
    if (error) throw error;
    state.verification.resendAt = Date.now() + 60000;
    state.message = "If this address can be verified, a fresh confirmation link will arrive shortly.";
    state.messageKind = "success";
  } catch (error) {
    state.message = mapAuthError(error);
    state.messageKind = "error";
  } finally {
    state.busy = false;
    renderVerification();
  }
}

function callbackErrorMessage() {
  const search = new URLSearchParams(window.location.search || "");
  const hash = new URLSearchParams(String(window.location.hash || "").replace(/^#/, ""));
  const code = search.get("error") || hash.get("error");
  if (!code) return "";
  const description = (search.get("error_description") || hash.get("error_description") || "").toLowerCase();
  try { window.history?.replaceState(null, "", redirectUrl()); } catch { /* The browser may disallow history updates. */ }
  if (/access_denied|cancel/i.test(code + " " + description)) return "Sign-in was cancelled. You can try again whenever you’re ready.";
  return "We could not complete sign-in. Please try again.";
}

async function activate(user) {
  if (!user) {
    state.screen = "login";
    state.message = "Your session ended. Sign in again to continue.";
    state.messageKind = "error";
    renderAuth();
    return;
  }
  if (activationPromise) return activationPromise;
  activationPromise = (async () => {
    state.screen = "loading";
    state.busy = false;
    renderAuth();
    try {
      const { data, error } = await supabaseClient.auth.getUser();
      if (error) throw error;
      if (state.recoveryFlow) return;
      if (!data.user?.id || data.user.id !== user.id) throw new Error("Sign in again to continue.");
      if (data.user?.email && !data.user.email_confirmed_at) {
        state.verification = { email: data.user.email, resendAt: 0 };
        state.screen = "verification";
        state.message = "Confirm your email before continuing. If this address is eligible, a verification link can be sent again.";
        state.messageKind = "info";
        renderAuth();
        return;
      }
      const identity = await getIdentity(supabaseClient, data.user);
      if (state.recoveryFlow) return;
      const profile = identity.profile || {};
      const affiliation = profile.affiliation_type || "student";
      const missingCampusIdentity = !profile.university_id || !profile.campus_id || !profile.affiliation_type || (affiliation === "student" && (!profile.matric_number || !profile.faculty || !profile.department || !profile.academic_level)) || (affiliation === "staff" && !profile.department);
      const bannedUntil = Date.parse(data.user?.banned_until || "");
      if (identity.suspendedAt || (Number.isFinite(bannedUntil) && bannedUntil > Date.now())) {
        state.identity = identity;
        state.screen = "suspended";
        state.message = "Your account is currently unavailable. Contact UNIVERY support for help.";
        state.messageKind = "error";
        suppressSignOutReload = true;
        try {
          const { error: signOutError } = await supabaseClient.auth.signOut({ scope: "local" });
          if (signOutError) state.message = "Your account is paused. Use Return to sign in to clear this session, then contact UNIVERY support.";
        } catch {
          state.message = "Your account is paused. Use Return to sign in to clear this session, then contact UNIVERY support.";
        } finally {
          suppressSignOutReload = false;
        }
        renderAuth();
        return;
      }
      if (!identity.roles.length) throw new Error("No approved role is attached to this account. Contact UNIVERY operations.");
      try { const uploaded = await uploadPendingAvatar(data.user.id); if (uploaded) identity.profile.avatar_path = uploaded; } catch (avatarError) { console.warn("UNIVERY avatar upload deferred:", avatarError?.message || avatarError); }
      state.identity = identity;
      if (missingCampusIdentity || !identity.onboarding.completed || !identity.onboarding.policiesAccepted) {
        const selected = state.campuses.find((campus) => campus.id === identity.profile.campus_id);
        state.onboarding = {
          step: missingCampusIdentity ? 1 : identity.onboarding.completed ? 3 : Math.min(3, Math.max(1, identity.onboarding.step || 1)),
          fullName: identity.profile.full_name || data.user.user_metadata?.name || "",
          phone: identity.profile.phone || data.user.user_metadata?.phone || "",
          universityId: identity.profile.university_id || selected?.university_id || "",
          campusId: identity.profile.campus_id || "",
          campusType: selected?.campus_type || "",
          affiliationType: identity.profile.affiliation_type || "",
          matricNumber: identity.profile.matric_number || "",
          faculty: identity.profile.faculty || "",
          department: identity.profile.department || "",
          academicLevel: identity.profile.academic_level || "",
          preferences: [...identity.onboarding.preferences],
          acceptPolicies: false,
          busy: false
        };
        state.message = "";
        state.screen = "onboarding";
        renderAuth();
        return;
      }
      enterApplication(identity);
    } catch (error) {
      if (state.recoveryFlow) return;
      state.screen = "profile-error";
      state.message = mapAuthError(error);
      renderAuth();
    }
  })().finally(() => { activationPromise = null; });
  return activationPromise;
}

function enterApplication(identity) {
  state.identity = identity;
  state.screen = "app";
  window.UNIVERY_SUPABASE = supabaseClient;
  window.UNIVERY_CONTEXT = { ...identity, preview: false };
  const referralCode = String(identity.user?.user_metadata?.univery_referral_code || "").trim();
  const referralRole = String(identity.user?.user_metadata?.univery_referral_role || "customer");
  if (referralCode && window.UNIVERY_REFERRALS?.submitSignupReferral) {
    void (async () => {
      try {
        await window.UNIVERY_REFERRALS.submitSignupReferral(referralCode, ["customer","merchant","rider"].includes(referralRole) ? referralRole : "customer");
      } catch (error) {
        window.App?.showToast(error?.message || "Referral could not be applied.");
      } finally {
        await supabaseClient.auth.updateUser({ data: { univery_referral_code: null, univery_referral_role: null } }).catch(() => {});
      }
    })();
  }
  window.UNIVERY_APPLY_ROLE = async (role, details = {}) => {
    try {
      await applyForRole(supabaseClient, role, identity, details);
      state.identity = await getIdentity(supabaseClient, identity.user);
      window.UNIVERY_CONTEXT = { ...state.identity, preview: false };
      if (window.App?.setIdentity) window.App.setIdentity(window.UNIVERY_CONTEXT);
    } catch (error) {
      window.App?.showToast(mapAuthError(error));
      throw error;
    }
  };
  const target = intendedRedirectTarget();
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (target && target !== current) {
    const role = pendingPartnerRole();
    if (role) { try { window.sessionStorage.setItem(PARTNER_INTENT_KEY, role); } catch {} }
    window.location.replace(target);
    return;
  }
  if (window.App?.setIdentity) {
    window.App.setIdentity(window.UNIVERY_CONTEXT);
    openPendingPartnerProfile(identity);
  } else {
    void import("../domain.js").then(() => import("../app.js")).then(() => openPendingPartnerProfile(identity));
  }
}

function openPendingPartnerProfile(identity) {
  const role = pendingPartnerRole();
  if (!role) return;
  setPartnerIntent("");
  if (identity.roles.includes(role)) return;
  window.App?.setPage("profile");
  window.App?.showToast("Your account is ready. Continue your " + (role === "influencer" ? "ambassador" : role) + " request from Profile → Partner access. Applications require review.");
}

function wireOnboardingForm() {
  wirePolicyDialog();
  const form = host.querySelector("#onboarding-form");
  if (!form) return;
  form.addEventListener("input", (event) => {
    const target = event.target;
    if (target.name === "full_name") state.onboarding.fullName = target.value;
    if (target.name === "phone") state.onboarding.phone = target.value;
    if (target.name === "matric_number") state.onboarding.matricNumber = String(target.value || "").toUpperCase().replace(/\s+/gu, "");
    if (target.name === "department") state.onboarding.department = target.value;
    if (target.name === "faculty") {
      state.onboarding.faculty = target.value;
      state.onboarding.department = "";
      delete state.onboardingErrors.faculty;
      delete state.onboardingErrors.department;
      renderOnboarding();
      host.querySelector('[name="department"]')?.focus();
    }
    if (target.name === "academic_level") state.onboarding.academicLevel = target.value;
    if (target.name === "preference") {
      state.onboarding.preferences = Array.from(form.querySelectorAll('[name="preference"]:checked')).map((item) => item.value);
      target.closest(".preference-card")?.classList.toggle("is-selected", target.checked);
      const mark = target.closest(".preference-card")?.querySelector(".preference-mark");
      if (mark) mark.textContent = target.checked ? "✓" : "+";
    }
    if (target.name === "accept_policies") state.onboarding.acceptPolicies = target.checked;
  });
  form.addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "university_id") {
      state.onboarding.universityId = target.value;
      state.onboarding.campusId = "";
      delete state.onboardingErrors.university_id;
      delete state.onboardingErrors.campus_id;
      renderOnboarding();
      host.querySelector('[name="campus_id"]')?.focus();
    }
    if (target.name === "campus_id") {
      state.onboarding.campusId = target.value;
      delete state.onboardingErrors.campus_id;
    }
    if (target.name === "account_type") {
      state.onboarding.affiliationType = target.value === "student" ? "student" : "visitor";
      if (target.value !== "student") {
        state.onboarding.matricNumber = "";
        state.onboarding.faculty = "";
        state.onboarding.department = "";
        state.onboarding.academicLevel = "";
      }
      state.onboardingErrors = {};
      renderOnboarding();
    }
    if (target.name === "nonstudent_affiliation") {
      state.onboarding.affiliationType = ["staff","visitor","other"].includes(target.value) ? target.value : "visitor";
      if (target.value !== "staff") state.onboarding.department = "";
      state.onboardingErrors = {};
      renderOnboarding();
    }
  });
  host.querySelector('[data-onboarding-action="back"]')?.addEventListener("click", () => {
    if (state.busy) return;
    state.onboarding.step = Math.max(1, state.onboarding.step - 1);
    state.message = "";
    state.onboardingErrors = {};
    renderOnboarding();
  });
  form.addEventListener("submit", handleOnboardingSubmit);
}

async function handleOnboardingSubmit(event) {
  event.preventDefault();
  if (state.busy) return;
  const form = event.currentTarget;
  if (state.onboarding.step === 1) {
    const errors = {};
    const name = String(state.onboarding.fullName || "").trim();
    if (name.length < 2 || name.length > 120) errors.full_name = "Enter a name between 2 and 120 characters.";
    const phone = normalizeNigerianPhone(state.onboarding.phone);
    if (!phone) errors.phone = "Enter a valid Nigerian mobile number, such as 0801 234 5678.";
    const campus = state.campuses.find((item) => item.id === state.onboarding.campusId && item.university_id === state.onboarding.universityId);
    if (!state.onboarding.universityId) errors.university_id = "Choose your university.";
    if (!campus) errors.campus_id = "Choose an active campus.";
    const affiliation = state.onboarding.affiliationType || "";
    if (!["student","staff","visitor","other"].includes(affiliation)) errors.affiliation_type = "Choose whether you are a student.";
    if (affiliation === "student" && !/^[A-Z0-9][A-Z0-9/.-]{2,39}$/u.test(String(state.onboarding.matricNumber || "").trim().toUpperCase())) errors.matric_number = "Enter your matric number as shown on your student ID.";
    if (affiliation === "student" && !String(state.onboarding.faculty || "").trim()) errors.faculty = "Enter your faculty.";
    if (["student","staff"].includes(affiliation) && !String(state.onboarding.department || "").trim()) errors.department = "Enter your department.";
    if (affiliation === "student" && !String(state.onboarding.academicLevel || "").trim()) errors.academic_level = "Choose your current level.";
    if (Object.keys(errors).length) {
      state.onboardingErrors = errors;
      renderOnboarding();
      host.querySelector("[aria-invalid='true']")?.focus();
      return;
    }
    state.onboarding.fullName = name;
    state.onboarding.phone = phone;
    await persistOnboarding(1, () => { state.onboarding.step = 2; });
    return;
  }
  if (state.onboarding.step === 2) {
    state.onboarding.preferences = Array.from(form.querySelectorAll('[name="preference"]:checked')).map((item) => item.value);
    await persistOnboarding(2, () => { state.onboarding.step = 3; });
    return;
  }
  const accepted = Boolean(form.querySelector('[name="accept_policies"]')?.checked);
  state.onboarding.acceptPolicies = accepted;
  if (!accepted) {
    state.onboardingErrors = { accept_policies: "Please agree to the Terms and acknowledge the Privacy Notice." };
    renderOnboarding();
    host.querySelector('[name="accept_policies"]')?.focus();
    return;
  }
  await persistOnboarding(3, async () => {
    const identity = await getIdentity(supabaseClient, state.identity.user);
    if (!identity.onboarding.completed) throw new Error("Your campus setup did not finish. Please try again.");
    enterApplication(identity);
  }, true);
}

async function persistOnboarding(step, afterSave, acceptPolicies = state.onboarding.acceptPolicies) {
  state.busy = true;
  state.message = "";
  state.onboardingErrors = {};
  renderOnboarding();
  try {
    await saveOnboardingProgress(supabaseClient, {
      step,
      fullName: String(state.onboarding.fullName || "").trim(),
      phone: state.onboarding.phone,
      campusId: state.onboarding.campusId,
      affiliationType: state.onboarding.affiliationType,
      matricNumber: String(state.onboarding.matricNumber || "").trim().toUpperCase(),
      faculty: state.onboarding.faculty,
      department: state.onboarding.department,
      academicLevel: state.onboarding.academicLevel,
      preferences: state.onboarding.preferences,
      acceptPolicies: Boolean(acceptPolicies)
    });
    await afterSave();
  } catch (error) {
    state.message = mapAuthError(error);
    state.messageKind = "error";
  } finally {
    state.busy = false;
    if (state.screen === "onboarding") renderOnboarding();
  }
}

function wireOnboardingBackButton() {
  host.querySelectorAll('[data-onboarding-action="back"]').forEach((button) => button.addEventListener("click", () => {
    state.onboarding.step = Math.max(1, state.onboarding.step - 1);
    state.message = "";
    renderOnboarding();
  }));
}

async function loadCampuses({ render = true } = {}) {
  state.campusError = "";
  if (render) { state.message = ""; renderAuth(); }
  try {
    state.campuses = await getCampusOptions(supabaseClient);
  } catch (error) {
    state.campusError = mapAuthError(error);
  }
  if (render || state.screen === "onboarding") renderAuth();
}

function startPreview() {
  if (state.busy || state.recoveryFlow) return;
  clearSensitiveValues();
  state.visiblePasswords = {};
  state.avatarPreview = "";
  state.screen = "preview";
  setPartnerIntent("");
  renderPublicHome();
}

export async function startAuthentication(supabase) {
  supabaseClient = supabase;
  window.UNIVERY_SUPABASE = supabase;
  window.UNIVERY_SIGN_OUT = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    clearSensitiveValues();
    state.visiblePasswords = {};
    setPartnerIntent("");
  };

  const callbackMessage = callbackErrorMessage();
  if (callbackMessage) {
    state.message = callbackMessage;
    state.messageKind = "error";
  }
  renderLoading("Welcome to your campus", "Loading the UNIVERY homepage.");
  const campusPromise = loadCampuses({ render: false });
  let initializing = true;
  if (authSubscription?.unsubscribe) authSubscription.unsubscribe();
  const subscription = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      state.recoveryFlow = true;
      state.screen = "password";
      state.message = "Choose a new password for your account.";
      state.messageKind = "info";
      clearSensitiveValues();
      state.visiblePasswords = {};
      state.values.email = session?.user?.email || "";
      renderAuth();
    } else if (event === "SIGNED_OUT" && !suppressSignOutReload && window.UNIVERY_CONTEXT?.preview !== true) {
      window.location.reload();
    } else if (event === "SIGNED_IN" && session?.user && !initializing && !state.busy && !state.recoveryFlow
      && !(state.identity?.user?.id === session.user.id && ["app", "onboarding"].includes(state.screen))) {
      // Leave the auth SDK callback before invoking further SDK methods.
      window.setTimeout(() => { void campusPromise.then(() => activate(session.user)); }, 0);
    }
  });
  authSubscription = subscription.data?.subscription || subscription.subscription || null;

  let sessionResult;
  try {
    sessionResult = await supabase.auth.getSession();
  } catch (error) {
    initializing = false;
    state.screen = "login";
    state.message = mapAuthError(error);
    state.messageKind = "error";
    renderAuth();
    return () => authSubscription?.unsubscribe?.();
  }
  const { data, error } = sessionResult;

  if (error) {
    initializing = false;
    state.screen = "login";
    state.message = mapAuthError(error);
    state.messageKind = "error";
    renderAuth();
    return () => authSubscription?.unsubscribe?.();
  }
  initializing = false;
  if (data.session?.user && !state.recoveryFlow) {
    await campusPromise;
    await activate(data.session.user);
  }
  else if (state.recoveryFlow) return () => authSubscription?.unsubscribe?.();
  else if (callbackMessage) {
    state.screen = "login";
    state.message = callbackMessage;
    state.messageKind = "error";
    renderAuth();
  }
  else if (pendingPartnerRole()) {
    state.screen = "login";
    state.message = "Sign in to continue your partner application.";
    state.messageKind = "info";
    renderAuth();
  }
  else startPreview();
  return () => authSubscription?.unsubscribe?.();
}

export { renderMissingConfiguration, startPreview };
