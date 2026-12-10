import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "kiosco-cherry",
    compatibilityDate: "2026-12-07",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.1,
      },
    },
    env: {
      DB: bindings.d1({
        name: "kiosco-cherry-db",
        id: "8c523026-1c9d-4af2-ad04-fb09b0aacbfc",
      }),
      AI: bindings.ai(),
      APP_NAME: bindings.text("Kiosco Cherry"),
      CURRENCY_SYMBOL: bindings.text("S/"),
      ADMIN_PIN: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
    },
  },
});
