"use strict";

// Suka & komentar artikel harus memakai tabel yang benar-benar ada di database live.
const test = require("node:test");
const assert = require("node:assert/strict");

const ARTICLE = { id: "747f4734-d14e-48a0-93ec-fa3d86388579", slug: "berita-uji", status: "published", published_at: "2026-11-01T00:00:00Z" };
const json = (status, payload, headers) => new Response(payload === null ? null : JSON.stringify(payload), { status, headers: { "Content-Type": "application/json", ...headers } });
const response = () => ({ statusCode: 0, body: "", setHeader() {}, end(value) { this.body = value || ""; } });

async function run(req) {
  const original = global.fetch;
  process.env.SUPABASE_URL = "https://project.test";
  process.env.SUPABASE_ANON_KEY = "k";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "s";
  process.env.DDPE_RATE_LIMIT_SECRET = "x".repeat(40);
  const calls = [];
  global.fetch = async (rawUrl, init) => {
    const url = decodeURIComponent(rawUrl);
    const method = (init && init.method) || "GET";
    calls.push({ method, url, body: init && init.body ? JSON.parse(init.body) : null, prefer: init && init.headers && init.headers.Prefer });
    assert.ok(!/cms_comments|cms_likes/.test(url), "tabel cms_* tidak ada di database live");
    if (url.includes("site_articles")) return json(200, [ARTICLE]);
    if (url.includes("/rpc/consume_ddpe_rate_limit")) return json(200, true);
    if (url.includes("/article_likes") && method === "HEAD") return json(200, null, { "content-range": "0-2/3" });
    if (url.includes("/article_likes")) return new Response(null, { status: 204 });
    if (url.includes("/article_comments") && method === "GET") return json(200, [{ id: "c1", user_name: "Pembaca", comment_text: "Bagus sekali", created_at: "2026-11-02T00:00:00Z" }]);
    if (url.includes("/article_comments")) return new Response(null, { status: 201 });
    throw new Error("unexpected " + url);
  };
  try {
    const res = response();
    await require("../api/engagement")(req, res);
    return { status: res.statusCode, body: JSON.parse(res.body), calls };
  } finally { global.fetch = original; }
}
const headers = { host: "ddpe.test", origin: "https://ddpe.test", "x-forwarded-for": "203.0.113.5" };

test("memuat jumlah suka dan komentar yang disetujui", async () => {
  const result = await run({ method: "GET", headers, query: { id: "berita-uji" } });
  assert.equal(result.status, 200);
  assert.equal(result.body.likes, 3);
  assert.deepEqual(result.body.comments, [{ id: "c1", name: "Pembaca", body: "Bagus sekali", created_at: "2026-11-02T00:00:00Z" }]);
  assert.ok(result.calls.some((c) => c.url.includes("article_comments") && c.url.includes("status=eq.approved")));
});

test("suka disimpan dengan user_identifier tersamar dan bisa dibatalkan", async () => {
  const visitor = "3b241101-e2bb-4255-8caf-4136c566a962";
  const like = await run({ method: "POST", headers, body: { id: "berita-uji", action: "like", visitor, liked: true } });
  assert.equal(like.status, 200);
  const insert = like.calls.find((c) => c.method === "POST" && c.url.includes("article_likes"));
  assert.ok(insert.url.includes("on_conflict=article_id,user_identifier"));
  assert.equal(insert.body.article_id, ARTICLE.id);
  assert.match(insert.body.user_identifier, /^[0-9a-f]{64}$/);
  assert.notEqual(insert.body.user_identifier, visitor, "ID pengunjung tidak disimpan mentah");
  const unlike = await run({ method: "POST", headers, body: { id: "berita-uji", action: "like", visitor, liked: false } });
  assert.ok(unlike.calls.some((c) => c.method === "DELETE" && c.url.includes("user_identifier=eq." + insert.body.user_identifier)));
});

test("komentar baru tersembunyi sampai ditampilkan pengurus", async () => {
  const result = await run({ method: "POST", headers, body: { id: "berita-uji", action: "comment", name: "Pembaca", body: "Komentar uji yang cukup panjang", status: "approved" } });
  assert.equal(result.status, 201);
  const insert = result.calls.find((c) => c.method === "POST" && c.url.includes("article_comments"));
  assert.deepEqual(insert.body, { article_id: ARTICLE.id, user_name: "Pembaca", comment_text: "Komentar uji yang cukup panjang", status: "rejected" });
});
