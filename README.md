# F&P Courier driver app

Expo 54 app for riders. The API and web console are in the `f-and-p-admin` repository.

```bash
npm install
npx expo start        # EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be set in .env
npm run typecheck
npm run lint
npm test              # Node 22.18 or newer
```

Only accounts with the `driver` role can sign in. An admin sets it under Users in the web console. A driver already added there by email is linked at first sign-in, once they have verified that address.

## How it works

- `lib/flow.ts` decides the rider's next step: accept, scan to collect, warehouse, start delivery, hand over.
- A job becomes Delivered only after a signature or the customer's 6-digit code is accepted (`app/signature.tsx`).
- `hooks/useLocationReporting.ts` shares the position while the app is open. Without a signal, positions stay on the phone (`lib/locationQueue.ts`) and are sent later.
- `lib/outbox.ts` saves every accept, scan, problem report and signature on the phone before sending it. Without a signal they wait, survive a restart, and are sent in order with the time they really happened. If the server refuses one, the rider is told and chooses what to do. Delivery codes and M-Pesa prompts still need a signal.
- Unsent work stays on the phone at sign-out, for the same rider only.
- `hooks/useJobAlerts.ts` registers the phone for alerts about new, changed and removed jobs. The API sends them, and tapping one opens the job.
- A label that won't scan can be typed in instead. The number still has to match the job.
- The active job list is saved on the phone, so addresses are readable offline. It is erased at sign-out.

## Before job alerts work on Android

Google delivers alerts through Firebase, so this is needed once:

1. In the Firebase console, add an Android app named `com.fandpcourier.app` and download `google-services.json`.
2. Put it in this folder, and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`.
3. In Firebase, create a service account key. Upload it with `eas credentials` (Android, Google Service Account, FCM V1). Never commit that key.

On iPhone, `eas build` sets this up when it asks about push notifications. Test on a real phone with a built app: Expo Go on Android doesn't get alerts.

Notification and location settings changed in `app.json`, so this version needs a new build, not only an over-the-air update.
