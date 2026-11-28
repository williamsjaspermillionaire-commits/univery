export const TERMS_VERSION = "2026-11-28";
export const PRIVACY_VERSION = "2026-11-28";

export const POLICY_COPY = {
  terms: {
    title: "UNIVERY account terms",
    version: "Draft · 28 November 2026",
    intro: "These plain-language account terms are a product draft and need review before public launch.",
    points: [
      "Use accurate account details and keep your sign-in credentials private.",
      "Use UNIVERY respectfully and follow your university and campus rules.",
      "Customer access is available after onboarding. Merchant, rider and ambassador modes require separate review and approval.",
      "Do not use the service to mislead users, manipulate referrals, evade approvals or interfere with campus operations.",
      "Features identified as preview or demo are not live commerce, payment, dispatch or delivery services."
    ]
  },
  privacy: {
    title: "UNIVERY privacy notice",
    version: "Draft · 28 November 2026",
    intro: "This notice describes the account setup that is currently implemented. It needs review before public launch.",
    points: [
      "Account setup sends your name and email to Supabase Auth and saves your selected university and campus in your UNIVERY profile.",
      "Your Supabase session stays in this browser. Choose “Keep me signed in” to persist it on this device; otherwise it is limited to the current browser session.",
      "Authentication requests and profile data are processed by the Supabase project configured for UNIVERY.",
      "The commerce preview stores demo orders and preferences in browser storage. It does not represent real orders or payments.",
      "A public privacy contact and account-data request process still need to be published before launch."
    ]
  }
};
