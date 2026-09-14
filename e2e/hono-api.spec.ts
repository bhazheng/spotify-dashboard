import { test, expect } from "@playwright/test";
import { app } from "@/server/hono/app";

test.describe("Hono.js Backend Universal Router", () => {
  test("GET /api/health returns framework status", async () => {
    const res = await app.fetch(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.framework).toContain("Hono.js");
  });

  test("GET /health root alias returns framework status", async () => {
    const res = await app.fetch(new Request("http://localhost/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
  });

  test("GET /api/vault/health checks database alive", async () => {
    const res = await app.fetch(new Request("http://localhost/api/vault/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.standard).toContain("hono");
  });

  test("GET /vault/health alias works correctly", async () => {
    const res = await app.fetch(new Request("http://localhost/vault/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
  });

  test("GET /api/spotify/me returns null gracefully when unauthenticated", async () => {
    const res = await app.fetch(new Request("http://localhost/api/spotify/me"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toBeNull();
  });

  test("GET /api/vault/top-artists returns an array", async () => {
    const res = await app.fetch(new Request("http://localhost/api/vault/top-artists?userId=test-user"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  test("GET /api/vault/top-tracks returns an array", async () => {
    const res = await app.fetch(new Request("http://localhost/api/vault/top-tracks?userId=test-user"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
  });

  test("GET /api/vault/track and /api/vault/track-dive route properly", async () => {
    const res1 = await app.fetch(new Request("http://localhost/api/vault/track?id=test"));
    expect(res1.status).toBe(200);

    const res2 = await app.fetch(new Request("http://localhost/api/vault/track-dive?id=test"));
    expect(res2.status).toBe(200);
  });

  test("GET /api/vault/album and /api/vault/album-dive route properly", async () => {
    const res1 = await app.fetch(new Request("http://localhost/api/vault/album?id=test"));
    expect(res1.status).toBe(200);

    const res2 = await app.fetch(new Request("http://localhost/api/vault/album-dive?id=test"));
    expect(res2.status).toBe(200);
  });

  test("GET /api/vault/artist and /api/vault/artist-dive route properly", async () => {
    const res1 = await app.fetch(new Request("http://localhost/api/vault/artist?name=test"));
    expect(res1.status).toBe(200);

    const res2 = await app.fetch(new Request("http://localhost/api/vault/artist-dive?artistName=test"));
    expect(res2.status).toBe(200);
  });

  test("POST /api/query requires authentication when secret is configured", async () => {
    const res = await app.fetch(
      new Request("http://localhost/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "SELECT 1" }),
      }),
      { D1_REST_SECRET: "test-secret" }
    );
    expect(res.status).toBe(401);
  });

  test("GET /api/non-existent returns 404 with json", async () => {
    const res = await app.fetch(new Request("http://localhost/api/non-existent"));
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toBe("Endpoint Not Found");
  });
  test("GET /api/vault/analytics/:chart returns data for all 9 metrics", async () => {
    const metrics = ["velocity", "calendar", "duration", "sessions", "discovery", "golden-hour", "behavior", "albums", "genres"];
    for (const m of metrics) {
      const res = await app.fetch(new Request(`http://localhost/api/vault/analytics/${m}?userId=test-user&start=0&end=0`));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).not.toBeNull();
    }
  });

  test("Hono Client (RPC) can format and target typed endpoints", async () => {
    const { honoClient } = await import("@/lib/hono-client");
    expect(honoClient).toBeDefined();
    expect(honoClient.api).toBeDefined();
    expect(honoClient.api.vault).toBeDefined();
    expect(honoClient.api.spotify).toBeDefined();

    // Verify typecheck of RPC endpoints
    const statsUrl = honoClient.api.vault.stats.$url();
    expect(statsUrl.pathname).toBe("/api/vault/stats");

    const meUrl = honoClient.api.spotify.me.$url();
    expect(meUrl.pathname).toBe("/api/spotify/me");

    // Test calling via RPC
    const res = await honoClient.api.vault.stats.$get({
      query: { userId: "test-user", start: "0", end: "1000", sortBy: "ms" },
    });
    expect(res.status).toBe(200);
  });
});
