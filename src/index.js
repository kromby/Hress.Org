import * as Sentry from "@sentry/react";
import { StrictMode, useEffect } from "react";
import { useLocation, useNavigationType, createRoutesFromChildren, matchRoutes } from "react-router-dom";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import "./index.css";
import { registerPushServiceWorker } from "./pushServiceWorker";
import config from "react-global-configuration";
import App from "./pages/App";
import packageJson from "../package.json";

Sentry.init({
  dsn: import.meta.env.REACT_APP_SENTRY_DSN,
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.reactRouterV7BrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    Sentry.replayIntegration(),
  ],
  tracesSampleRate: 1.0,
  tracePropagationTargets: ["localhost", /^https:\/\/hress\.org/],
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
  initialScope: {
    tags: { version: packageJson.version ?? import.meta.env.REACT_APP_VERSION },
  },
});

function setConfig() {
  config.set(
    {
      apiPath: import.meta.env.REACT_APP_API_PATH ?? window.location.hostname,
      authPath: import.meta.env.REACT_APP_AUTH_PATH ?? "https://auth.hress.org",
      imagePath: import.meta.env.REACT_APP_IMAGE_PATH,
      omdb: import.meta.env.REACT_APP_OMDB,
      nominationsYearId:
        Number(import.meta.env.REACT_APP_NOMINATIONS_YEAR_ID) || 5437,
      // The groups on /gang, in order. "US_L_HEAD" (Harðhausar) can be added.
      gangGroups: ["US_L_HRESS", "US_L_FRND"],
    },
    {
      freeze: false,
      environment: "prod",
    }
  );
  config.set({});

  config.setEnvironment("prod");
}
setConfig();

window.addEventListener("error", (e) => {
  if (
    e.message === "ResizeObserver loop completed with undelivered notifications." ||
    e.message === "ResizeObserver loop limit exceeded"
  ) {
    e.stopImmediatePropagation();
  }
});

// skipcq: JS-0002
console.log(
  "Hress version: " + (packageJson.version ?? import.meta.env.REACT_APP_VERSION)
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

const container = document.getElementById("content");
const root = createRoot(container);
root.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);

registerPushServiceWorker();
