# F&P Courier driver app

Expo 58 app for riders. Needs iOS 16.4 or Android 7, and newer. The API and web console are in the `f-and-p-admin` repository.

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
- A job becomes Delivered only after a signature, the customer's 6-digit code, or a photo with the name of the person who took the package (`app/signature.tsx`).
- `hooks/useLocationReporting.ts` shares the position while the app is open and, during an accepted job, with the phone locked. Android shows a notice while it does. Without a signal, positions stay on the phone (`lib/locationQueue.ts`) and are sent later.
- `lib/outbox.ts` saves every accept, scan, problem report, signature and photo on the phone before sending it. Without a signal they wait, survive a restart, and are sent in order with the time they really happened. If the server refuses one, the rider is told and chooses what to do. Delivery codes and M-Pesa prompts still need a signal.
- Unsent work stays on the phone at sign-out, for the same rider only.
- `hooks/useJobAlerts.ts` registers the phone for alerts about new, changed and removed jobs. The API sends them, and tapping one opens the job.
- A label that won't scan can be typed in instead. The number still has to match the job.
- `lib/due.ts` works out what to collect. When a shop asked for its money, the package can't be handed over until M-Pesa confirms it. That needs a signal.
- The active job list is saved on the phone, so addresses are readable offline. It is erased at sign-out.

## Packages

`overrides` in `package.json` moves a few packages past versions with known security problems. After an Expo upgrade, try removing them: `npm audit` should stay at 0.

## Before you publish to the stores

- Release this version together with the API. The API no longer accepts version 1.0's way of finishing a delivery, unless `ALLOW_OLD_DRIVER_APP=true` is set there.
- `allowBackup` is off, so saved jobs, photos and signatures aren't copied to Google Drive.
- Version 1.2.0 moved from Expo 54 to 58, so it needs a new build. Increase `version` in `app.json` whenever that happens: updates over the air only reach builds with the same version.
- Android release builds are now shrunk, which can remove code that is only found while running. Test a `preview` build on a phone before each store release. To turn shrinking off, set `android.enableMinifyInReleaseBuilds` to `false` in the `expo-build-properties` part of `app.json`. The rule there keeps the scan vibration working.
- Google Play asks why the app uses a location foreground service. Answer: live delivery tracking, started by the rider, during an accepted job only. Apple may ask the same.
- For crash reports, set `EXPO_PUBLIC_SENTRY_DSN` in EAS. Without it, nothing is sent.

## Before job alerts work on Android

Google delivers alerts through Firebase, so this is needed once:

1. In the Firebase console, add an Android app named `com.fandpcourier.app` and download `google-services.json`.
2. Put it in this folder, and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`.
3. In Firebase, create a service account key. Upload it with `eas credentials` (Android, Google Service Account, FCM V1). Never commit that key.

On iPhone, `eas build` sets this up when it asks about push notifications. Test on a real phone with a built app: Expo Go on Android doesn't get alerts.

Notification and location settings changed in `app.json`, so this version needs a new build, not only an over-the-air update.
