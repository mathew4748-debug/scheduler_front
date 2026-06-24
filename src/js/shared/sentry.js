import * as Sentry from "@sentry/browser";

export function initSentry() {
  if (import.meta.env.MODE !== "prod") return;

  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    integrations: [
      Sentry.browserTracingIntegration(),
    ],
    tracesSampleRate: 1.0,
    tracePropagationTargets: [import.meta.env.VITE_BACKEND_BASE_URL],
    sendDefaultPii: true,
  });
}
