# UNIVERY architecture

## Current stack

- **Web client:** Vite, JavaScript modules, and the existing responsive UI in `app.js` and `styles.css`.
- **Authentication and data:** Supabase Auth and Postgres through `@supabase/supabase-js`.
- **Authorization:** Postgres Row Level Security, narrow table grants, and guarded RPCs. Client-side role state is for navigation; database checks are authoritative.
- **Server-side integrations:** Supabase Edge Functions. A Cloudinary upload function is implemented locally but awaits rotated credentials and deployment. Payment functions are being prepared separately.
- **Hosting:** Vercel settings are defined in `vercel.json`; no Vercel project has been confirmed as linked to this checkout.

## Data areas

The four applied migrations create identity and campus tables (`universities`, `campuses`, `profiles`, `user_roles`, `role_applications`, `audit_logs`) and commerce tables (`merchant_businesses`, `product_categories`, `products`, `product_inventory`, `customer_addresses`, `shopping_carts`, `shopping_cart_items`, `orders`, `order_items`, `order_events`). All 16 public tables have RLS enabled.

Catalog reads are scoped to approved, open merchant businesses and active/available products at the selected campus. Authenticated customers can manage only their own delivery addresses and cart, with ownership enforced by RLS and the service layer. Order RPCs validate account status and transitions. Order creation reserves stock and remains unpaid until a server-verified payment integration is active.

## Authentication flow

1. The browser creates a Supabase PKCE session using the public publishable key.
2. Email/password signup, Google OAuth, verification, recovery, and session restoration are handled by `src/auth.js`.
3. A database trigger creates only an incomplete customer identity; untrusted signup metadata cannot grant partner/admin roles or record consent.
4. The signed-in customer completes onboarding and policy acceptance through guarded identity services.
5. Privileged roles are granted only after protected review. Admin mode is isolated from ordinary role switching.

## Local preview boundary

The local preview uses browser-local sample data. Authenticated screens use Supabase-backed catalog, addresses, and cart services, and do not treat preview records as production records. Checkout, real orders, dispatch, and payment confirmation remain disabled until their server-side workflows are configured and verified.

## Main code locations

- `src/auth.js`: authentication, recovery, verification, onboarding, and identity runtime.
- `src/lib/supabase.js`: browser-safe client configuration and PKCE session storage.
- `src/services/identity.js`: profile, campus, onboarding, and role request services.
- `src/services/catalog.mjs`: public campus catalog reads.
- `src/services/customer-commerce.mjs`: authenticated address and cart operations.
- `src/services/orders.mjs`: guarded order RPC wrappers; not a payment confirmation path.
- `supabase/migrations/`: forward-only database changes.
- `supabase/functions/`: server-side integration functions.

For environment variables and provider setup, see [integrations](integrations.md). For deployment, see [deployment](deployment.md).
