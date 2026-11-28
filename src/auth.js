import { errorMessage } from "./lib/supabase.js";
import { getCampusOptions, getIdentity, applyForRole } from "./services/identity.js";

const host = document.getElementById("app");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const state = { screen: "login", campuses: [], message: "", busy: false, identity: null };
let supabaseClient;
let activationPromise = null;

function renderMissingConfiguration() {
  host.innerHTML = '<main class="auth-shell"><section class="auth-card"><a class="auth-brand" href="/" aria-label="UNIVERY">univery<span></span></a><span class="auth-eyebrow">CAMPUS LIFE, MADE EASIER</span><h1>Your campus,<br>within reach.</h1><p class="auth-copy">UNIVERY account access is ready for the project connection. Add the Supabase URL and publishable key to <code>.env.local</code> to enable sign-in.</p><div class="auth-config-note"><strong>Production authentication is not configured.</strong><span>No account, order or payment data is being stored by this screen.</span></div><button class="btn btn-lime auth-submit" type="button" data-action="preview">Explore the local preview <span aria-hidden="true">→</span></button><small class="auth-footnote">Preview uses this browser’s local demo data. Checkout, delivery and role approvals are not live.</small></section><aside class="auth-visual"><div class="auth-visual-mark">U</div><p>Made for campus.<br><strong>Built around you.</strong></p><span>UNIPORT · CHOBA</span></aside></main>';
  host.querySelector('[data-action="preview"]').addEventListener("click", startPreview);
}

function renderAuth() {
  if (state.screen === "loading") {
    host.innerHTML = '<main class="auth-shell"><section class="auth-card auth-loading"><a class="auth-brand" href="/">univery<span></span></a><div class="loading-mark"></div><h1>Opening your campus</h1><p>Checking your account and approved access.</p></section><aside class="auth-visual"><div class="auth-visual-mark">U</div><p>Made for campus.<br><strong>Built around you.</strong></p><span>UNIPORT · CHOBA</span></aside></main>';
    return;
  }
  if (state.screen === "profile-error") {
    host.innerHTML = '<main class="auth-shell"><section class="auth-card"><a class="auth-brand" href="/">univery<span></span></a><span class="auth-eyebrow">ACCOUNT SETUP</span><h1>We could not load<br>your campus profile.</h1><p class="auth-copy">' + escapeHtml(state.message) + '</p><button class="btn btn-secondary auth-submit" type="button" data-action="signout">Return to sign in</button><small class="auth-footnote">If this continues, confirm the Phase A migration was applied to the connected Supabase project.</small></section><aside class="auth-visual"><div class="auth-visual-mark">U</div><p>Made for campus.<br><strong>Built around you.</strong></p><span>UNIPORT · CHOBA</span></aside></main>';
    host.querySelector('[data-action="signout"]').addEventListener("click", () => supabaseClient.auth.signOut());
    return;
  }

  const register = state.screen === "register";
  const recovery = state.screen === "recovery";
  const password = state.screen === "password";
  const campusOptions = state.campuses.map((campus) => '<option value="' + escapeHtml(campus.id) + '">' + escapeHtml(campus.name + " · " + campus.universityName) + "</option>").join("");
  const fields = password
    ? '<label class="auth-field"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label>'
    : '<label class="auth-field"><span>Email address</span><input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>' + (recovery ? "" : '<label class="auth-field"><span>Password</span><input name="password" type="password" autocomplete="' + (register ? "new-password" : "current-password") + '" minlength="8" required placeholder="At least 8 characters"></label>') + (register ? '<label class="auth-field"><span>Your name</span><input name="full_name" autocomplete="name" minlength="2" maxlength="120" required placeholder="Full name"></label><label class="auth-field"><span>Your university and campus</span><select name="campus_id" required ' + (state.campuses.length ? "" : "disabled") + '><option value="">' + (state.campuses.length ? "Choose your campus" : "Campus list unavailable") + "</option>" + campusOptions + "</select></label>" : "");
  const title = password ? "Choose a new password." : recovery ? "Reset your password." : register ? "Join your campus." : "Welcome back.";
  const description = password ? "Use at least 8 characters for your new password." : recovery ? "We’ll send you a secure password reset link." : register ? "Create your account to see your campus and approved UNIVERY modes." : "Sign in to continue to your campus.";
  host.innerHTML = '<main class="auth-shell"><section class="auth-card"><a class="auth-brand" href="/" aria-label="UNIVERY">univery<span></span></a><span class="auth-eyebrow">CAMPUS LIFE, MADE EASIER</span><h1>' + title + '</h1><p class="auth-copy">' + description + '</p>' + (!recovery && !password ? '<div class="auth-tabs" role="tablist"><button type="button" role="tab" aria-selected="' + (!register) + '" data-screen="login">Sign in</button><button type="button" role="tab" aria-selected="' + register + '" data-screen="register">Create account</button></div>' : "") + '<form id="auth-form" class="auth-form" novalidate>' + fields + (state.message ? '<p class="auth-message" role="status">' + escapeHtml(state.message) + '</p>' : "") + '<button class="btn btn-lime auth-submit" type="submit" ' + (state.busy || (register && !state.campuses.length) ? "disabled" : "") + '>' + (state.busy ? "Please wait…" : password ? "Update password" : recovery ? "Send reset link" : register ? "Create account" : "Sign in") + ' <span aria-hidden="true">→</span></button></form>' + (state.screen === "login" ? '<button class="auth-link" type="button" data-screen="recovery">Forgot password?</button>' : '<button class="auth-link" type="button" data-screen="' + (recovery || password ? "login" : "login") + '">Back to sign in</button>') + '<small class="auth-footnote">By continuing, you agree to use UNIVERY in line with your campus community guidelines.</small></section><aside class="auth-visual"><div class="auth-visual-mark">U</div><p>Made for campus.<br><strong>Built around you.</strong></p><span>UNIPORT · CHOBA</span></aside></main>';

  host.querySelectorAll("[data-screen]").forEach((button) => button.addEventListener("click", () => {
    state.screen = button.dataset.screen;
    state.message = "";
    renderAuth();
  }));
  host.querySelector("#auth-form").addEventListener("submit", handleSubmit);
}

async function handleSubmit(event) {
  event.preventDefault();
  if (state.busy) return;
  const form = new FormData(event.currentTarget);
  const values = Object.fromEntries(form.entries());
  state.busy = true;
  state.message = "";
  renderAuth();
  try {
    if (state.screen === "login") {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email: values.email.trim(), password: values.password });
      if (error) throw error;
      await activate(data.user);
      return;
    }
    if (state.screen === "register") {
      const campus = state.campuses.find((item) => item.id === values.campus_id);
      if (!campus) throw new Error("Choose an active campus from the list.");
      const { data, error } = await supabaseClient.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: { data: { full_name: values.full_name.trim(), university_id: campus.university_id, campus_id: campus.id } }
      });
      if (error) throw error;
      if (data.session && data.user) {
        await activate(data.user);
        return;
      }
      state.screen = "login";
      state.message = "Check your email for a verification link. Sign in after you verify your address.";
    } else if (state.screen === "recovery") {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(values.email.trim(), { redirectTo: window.location.origin + window.location.pathname });
      if (error) throw error;
      state.screen = "login";
      state.message = "If an account exists for that address, a password reset link is on its way.";
    } else if (state.screen === "password") {
      const { error } = await supabaseClient.auth.updateUser({ password: values.password });
      if (error) throw error;
      state.screen = "login";
      state.message = "Your password was updated. Sign in with the new password.";
      await supabaseClient.auth.signOut();
    }
  } catch (error) {
    state.message = errorMessage(error);
  } finally {
    state.busy = false;
    if (state.screen !== "loading") renderAuth();
  }
}

async function activate(user) {
  if (state.screen === "password") return;
  if (!user) {
    state.screen = "login";
    state.message = "Your session ended. Sign in again to continue.";
    renderAuth();
    return;
  }
  if (activationPromise) return activationPromise;
  activationPromise = (async () => {
    state.screen = "loading";
    renderAuth();
    try {
      const { data, error } = await supabaseClient.auth.getUser();
      if (error) throw error;
      const identity = await getIdentity(supabaseClient, data.user);
      if (!identity.roles.length) throw new Error("No approved role is attached to this account. Contact UNIVERY operations.");
      state.identity = identity;
      window.UNIVERY_CONTEXT = { ...identity, preview: false };
      window.UNIVERY_APPLY_ROLE = async (role) => {
        try {
          await applyForRole(supabaseClient, role, identity);
          state.identity = await getIdentity(supabaseClient, identity.user);
          window.UNIVERY_CONTEXT = { ...state.identity, preview: false };
          if (window.App?.setIdentity) window.App.setIdentity(window.UNIVERY_CONTEXT);
        } catch (error) {
          window.App?.showToast(errorMessage(error));
          throw error;
        }
      };
      if (window.App?.setIdentity) window.App.setIdentity(window.UNIVERY_CONTEXT);
      else {
        await import("../domain.js");
        await import("../app.js");
      }
    } catch (error) {
      state.screen = "profile-error";
      state.message = errorMessage(error);
      renderAuth();
    }
  })().finally(() => { activationPromise = null; });
  return activationPromise;
}

function startPreview() {
  window.UNIVERY_CONTEXT = { preview: true, roles: ["customer", "merchant", "rider", "influencer", "admin"], campusLabel: "University of Port Harcourt · Choba" };
  import("../domain.js").then(() => import("../app.js"));
}

export async function startAuthentication(supabase) {
  supabaseClient = supabase;
  window.UNIVERY_SIGN_OUT = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };
  renderAuth();
  const campusesPromise = getCampusOptions(supabase).then((campuses) => { state.campuses = campuses; }).catch((error) => { state.message = errorMessage(error); });
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      state.screen = "password";
      state.message = "";
      renderAuth();
    } else if (event === "SIGNED_OUT" && window.UNIVERY_CONTEXT?.preview !== true) {
      window.location.reload();
    } else if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session?.user) {
      void activate(session.user);
    }
  });

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    state.message = errorMessage(error);
    await campusesPromise;
    renderAuth();
    return;
  }
  if (data.session?.user) {
    await campusesPromise;
    await activate(data.session.user);
    return;
  }
  await campusesPromise;
  renderAuth();
}

export { renderMissingConfiguration };
