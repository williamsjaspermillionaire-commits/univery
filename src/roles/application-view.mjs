import {
  applicationStatusLabel,
  submitBasicRoleApplication
} from "../services/roles/applications.mjs";

const ROLE_DETAILS = Object.freeze({
  merchant: {
    title: "Merchant application",
    eyebrow: "BUILD ON CAMPUS",
    description: "Request access to sell on UNIVERY. An approved role does not create a store or publish products.",
    detail: "A full review will need your business name and type, owner and contact details, campus address, operating hours, and settlement setup. Secure business records are not collected here yet."
  },
  rider: {
    title: "Rider application",
    eyebrow: "DELIVER ON CAMPUS",
    description: "Request rider access. A role request does not activate delivery work or allow you to accept deliveries.",
    detail: "A full review will need contact and address details, vehicle information, emergency contact, and identity checks. Identity documents and private rider records are not collected here yet."
  },
  influencer: {
    title: "Campus ambassador application",
    eyebrow: "REPRESENT YOUR CAMPUS",
    description: "Request ambassador access. Referral links and campaign tools stay unavailable until approved and built.",
    detail: "A full review will need your social profiles, audience, content category, and application statement. Those details are not stored by the current database yet."
  }
});

const ESCAPE_MAP = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ESCAPE_MAP[character]);
}

function latestApplication(applications, role) {
  return (Array.isArray(applications) ? applications : [])
    .filter((application) => application?.role === role)
    .slice()
    .sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")))[0] || null;
}

function hasRole(roles, expected) {
  return Array.isArray(roles) && roles.some((role) => typeof role === "string" && role.toLowerCase() === expected);
}

function statusMarkup(message, kind = "status") {
  if (!message) return '<p class="role-application-feedback" data-role-application-feedback aria-live="polite"></p>';
  const roleAttribute = kind === "error" ? "alert" : "status";
  return `<p class="auth-message role-application-feedback" data-role-application-feedback role="${roleAttribute}" aria-live="polite">${escapeHtml(message)}</p>`;
}

/**
 * Render the Phase A role request supported by the current database.
 * This intentionally does not collect role-specific or sensitive details:
 * those require their own reviewed tables and private storage.
 */
export function renderRoleApplicationView({
  role,
  identity,
  applications = [],
  loading = false,
  submitting = false,
  error = "",
  feedback = ""
} = {}) {
  const details = ROLE_DETAILS[role];
  if (!details) {
    return `<section class="role-applications" aria-labelledby="role-application-title">
      <h2 id="role-application-title">Role applications</h2>
      ${statusMarkup("Choose merchant, rider, or campus ambassador to continue.", "error")}
    </section>`;
  }

  const userId = identity?.user?.id;
  const profile = identity?.profile;
  const campusReady = Boolean(profile?.university_id && profile?.campus_id);
  const onboardingComplete = identity?.onboarding?.completed === true;
  const approved = hasRole(identity?.roles, role);
  const application = latestApplication(applications, role);
  const pending = application?.status === "pending";
  const canSubmit = Boolean(userId && onboardingComplete && campusReady && !approved && !pending && !loading && !submitting);
  const applicationStatus = application
    ? `<div class="role-application-row" data-application-status>
        <span><strong>Latest request</strong><small>${escapeHtml(applicationStatusLabel(application.status))}</small></span>
        <span class="session-chip">${escapeHtml(applicationStatusLabel(application.status))}</span>
      </div>`
    : `<p class="auth-footnote" data-no-application>No ${escapeHtml(role)} request submitted yet.</p>`;

  let readinessMessage = "";
  if (!userId) readinessMessage = "Sign in before submitting a role request.";
  else if (!onboardingComplete) readinessMessage = "Complete customer onboarding before submitting a role request.";
  else if (!campusReady) readinessMessage = "Choose an active university and campus before submitting a role request.";
  else if (approved) readinessMessage = "This role is already approved for your account.";
  else if (pending) readinessMessage = "Your request is under review. You cannot submit another while it is pending.";
  else if (loading) readinessMessage = "Loading your application status…";

  const message = error ? statusMarkup(error, "error") : feedback ? statusMarkup(feedback) : statusMarkup("");
  const noteId = `role-application-note-${role}`;

  return `<section class="role-applications" aria-labelledby="role-application-title"${submitting ? ' aria-busy="true"' : ""}>
    <span class="auth-eyebrow">${escapeHtml(details.eyebrow)}</span>
    <h2 id="role-application-title">${escapeHtml(details.title)}</h2>
    <p>${escapeHtml(details.description)}</p>
    <div class="auth-config-note">
      <strong>Role-specific review is not available yet</strong>
      <span>${escapeHtml(details.detail)}</span>
      <span>The current database supports a basic campus role request with an optional note. It does not store these detailed application fields or documents.</span>
    </div>
    ${readinessMessage ? statusMarkup(readinessMessage, approved || pending ? "status" : "error") : ""}
    ${message}
    ${applicationStatus}
    <form data-role-application-form data-role="${escapeHtml(role)}" class="auth-form" novalidate>
      <label class="auth-field" for="${noteId}">
        Optional note for the review team
        <input id="${noteId}" name="applicantNote" type="text" maxlength="1200" autocomplete="off" aria-describedby="${noteId}-help" placeholder="Share a short reason for your request">
      </label>
      <small id="${noteId}-help" class="auth-footnote">Do not include identity numbers, bank details, passwords, or private documents.</small>
      <button class="btn btn-lime auth-submit" type="submit"${canSubmit ? "" : " disabled"}>
        <span>${submitting ? "Submitting…" : "Submit basic role request"}</span>
      </button>
    </form>
  </section>`;
}

/**
 * Bind the rendered form to the existing Phase A role request service.
 * Returns an unsubscribe function so route changes do not stack listeners.
 */
export function bindRoleApplicationForm(root, {
  supabase,
  identity,
  role,
  onSuccess,
  onError
} = {}) {
  if (!root || typeof root.addEventListener !== "function") {
    throw new TypeError("A root element is required to bind the role application form.");
  }

  const handleSubmit = async (event) => {
    const form = event.target;
    if (!form?.matches?.("[data-role-application-form]")) return;
    event.preventDefault();
    if (form.dataset?.submitting === "true") return;

    const button = form.querySelector('button[type="submit"]');
    const feedback = root.querySelector("[data-role-application-feedback]");
    const noteField = form.elements?.namedItem("applicantNote");
    form.dataset.submitting = "true";
    if (button) button.disabled = true;
    if (feedback) {
      feedback.textContent = "Submitting your request…";
      feedback.setAttribute("role", "status");
    }

    try {
      const result = await submitBasicRoleApplication(supabase, {
        role,
        identity,
        applicantNote: noteField?.value || ""
      });
      form.dataset.submitted = "true";
      if (button) button.disabled = true;
      if (feedback) {
        feedback.textContent = `Request ${result.id} was submitted for review.`;
        feedback.setAttribute("role", "status");
      }
      if (typeof onSuccess === "function") {
        try { await onSuccess(result); } catch { /* The database request succeeded; keep that result clear. */ }
      }
      return result;
    } catch (submissionError) {
      const rawMessage = String(submissionError?.message || "");
      const text = /PGRST\\d+|SQLSTATE|Postgres|PostgREST|Supabase|schema cache|permission denied|row[- ]level security|JWT|duplicate key|constraint|does not exist/i.test(rawMessage)
        ? "Your request could not be submitted. Please try again shortly."
        : (rawMessage.length <= 180 ? rawMessage : "Your request could not be submitted. Please try again shortly.");
      if (feedback) {
        feedback.textContent = text;
        feedback.setAttribute("role", "alert");
      }
      if (typeof onError === "function") {
        try { onError(submissionError); } catch { /* Keep the form's own accessible error state. */ }
      }
      return null;
    } finally {
      form.dataset.submitting = "false";
      if (button) button.disabled = form.dataset.submitted === "true";
    }
  };

  root.addEventListener("submit", handleSubmit);
  return () => root.removeEventListener("submit", handleSubmit);
}
