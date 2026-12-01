# UNIVERY mobile app

This Expo/React Native workspace is a native Android and iOS client for the shared UNIVERY Supabase project.

## Current implementation

- Shared Supabase email/password sign-in, account creation and password recovery.
- PKCE email-link callback handling and native secure session storage.
- Protected customer app navigation.
- Read-only campus catalog and customer order history, scoped by Supabase RLS.
- Account profile and sign-out.

This is the first mobile delivery slice, not a complete replacement for every website workflow. Mobile merchant/rider/ambassador/admin workspaces, mobile cart and checkout, live delivery tracking, chat, push delivery, and mobile onboarding are not implemented yet. Do not treat this workspace as production-ready or submit it to app stores.

## Local development

Requirements: Node.js 20+, Expo Go or a development build. Android Studio/SDK is needed for local Android builds; local iOS builds require macOS and Xcode.

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set the public Supabase URL and publishable key. These `EXPO_PUBLIC_*` values are bundled into the app; never put service-role, Paystack, Cloudinary, or other server secrets here.
3. Run `npm run start`.
4. Run `npm run typecheck` and `npm run doctor` before building.

The app uses the `univery://auth/callback` scheme for email verification and password recovery. Add this redirect URL to the Supabase Auth allow list before testing those flows.

## Native builds

The app uses Expo Continuous Native Generation. Do not commit generated `android/` or `ios/` folders. After configuring the app's Expo project, use `npx eas-cli build --profile preview --platform android` or `--platform ios` for a cloud build. Store signing, Expo account access, Apple Developer membership, and Play Console access are external requirements; none are configured or verified here.
