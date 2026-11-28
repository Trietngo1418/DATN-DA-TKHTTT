import { describe, expect, it } from "vitest";
import { PROXY_RULES } from "../vite.config";

const rules = Object.keys(PROXY_RULES).map((k) => new RegExp(k));
const proxied = (path: string) => rules.some((r) => r.test(path));

describe("proxy của Vite dev giống Caddy", () => {
  it("chuyển /api, /docs, /redoc, /openapi.json sang backend", () => {
    for (const p of [
      "/api",
      "/api/v1/health",
      "/docs",
      "/docs/oauth2-redirect",
      "/redoc",
      "/openapi.json",
    ]) {
      expect(proxied(p), p).toBe(true);
    }
  });

  it("không chuyển route của web có tên gần giống", () => {
    for (const p of [
      "/app",
      "/apple",
      "/apis",
      "/docsx",
      "/admin",
      "/openapi.jsonx",
      "/openapi-json",
      "/openapiXjson",
      "/",
    ]) {
      expect(proxied(p), p).toBe(false);
    }
  });
});
