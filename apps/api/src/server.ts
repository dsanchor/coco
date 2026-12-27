import { buildApp } from "./app.js";
import { createStore } from "./store.js";

const production = process.env.NODE_ENV === "production";
const pin = process.env.PARENT_PIN ?? "";
const proxySecret = process.env.PROXY_SHARED_SECRET ?? "";
const allowedPrincipals = (process.env.ALLOWED_PRINCIPAL_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
if (!/^\d{6,12}$/.test(pin)) throw new Error("PARENT_PIN must contain 6 to 12 digits");
if (production && (proxySecret.length < 32 || allowedPrincipals.length === 0 || !process.env.APP_ORIGIN)) {
  throw new Error("Production requires PROXY_SHARED_SECRET, ALLOWED_PRINCIPAL_IDS and APP_ORIGIN");
}
const store = createStore();
await store.ready();
const app = await buildApp({ store, production, pin, proxySecret, allowedPrincipals, appOrigin: process.env.APP_ORIGIN });
await app.listen({ port: Number(process.env.PORT ?? 3000), host: "0.0.0.0" });
