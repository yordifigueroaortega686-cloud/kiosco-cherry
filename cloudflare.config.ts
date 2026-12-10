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
      // Reemplaza `id` con el UUID real al crear la base con `npx cf d1 create kiosco-cherry-db`
      DB: bindings.d1({
        name: "kiosco-cherry-db",
        id: "8b7d4c2a-6e1f-4a9b-9c3d-1e2f3a4b5c6d",
      }),
      APP_NAME: bindings.text("Kiosco Cherry"),
      CURRENCY_SYMBOL: bindings.text("S/"),
      ADMIN_PIN: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
    },
  },
});
