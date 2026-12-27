# F&P Courier driver app

Expo 54 app for riders. The API and web console are in the `f-and-p-admin` repository.

```bash
npm install
npx expo start        # EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be set in .env
npx tsc --noEmit
npm run lint
node --test tests/    # Node 22.18 or newer
```

Only accounts with the `driver` role can sign in. An admin sets it under Users in the web console. A driver already added there by email is linked at first sign-in, once they have verified that address.

## How it works

- `lib/flow.ts` decides the rider's next step: accept, scan to collect, warehouse, start delivery, hand over.
- A job becomes Delivered only after a signature or the customer's 6-digit code is accepted (`app/signature.tsx`).
- `hooks/useLocationReporting.ts` shares the position while the app is open. Without a signal, positions stay on the phone (`lib/locationQueue.ts`) and are sent later.
- The active job list is saved on the phone, so addresses are readable offline. It is erased at sign-out.

Location permission text changed in `app.json`, so this version needs a new build, not only an over-the-air update.
