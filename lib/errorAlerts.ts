import * as Sentry from "@sentry/react-native";

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;

const redact = (text: string) => text.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]").replace(/\+?\b(?:254|0)[17]\d{8}\b/g, "[phone]");

/** Reports crashes once EXPO_PUBLIC_SENTRY_DSN is set. Nothing about customers is included. */
export function startErrorAlerts() {
  if (!DSN || __DEV__) return;
  Sentry.init({
    dsn: DSN,
    sendDefaultPii: false,
    beforeBreadcrumb: () => null, // would hold addresses and names from requests and taps
    beforeSend: (event) => {
      delete event.user;
      delete event.request;
      for (const e of event.exception?.values ?? []) if (e.value) e.value = redact(e.value);
      return event;
    },
  });
}
export const reportError = (error: unknown) => {
  if (DSN && !__DEV__) Sentry.captureException(error);
};
