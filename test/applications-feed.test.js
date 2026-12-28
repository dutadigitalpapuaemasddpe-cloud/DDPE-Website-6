"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseApplicationMeta, buildApplicationsCsv, formatPhoneText } = require("../api/_lib/application-meta");
const adminHandler = require("../api/admin");
const applicationsFeed = (req, res) => adminHandler({ ...req, headers: req.headers || {}, query: { ...(req.query || {}), view: "applications_feed" } }, res);

function makeRes() {
  const headers = {};
  return {
    statusCode: 0,
    headers,
    body: "",
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(chunk) { this.body = chunk ? String(chunk) : ""; }
  };
}

test("parseApplicationMeta parses Batch 1 metadata including comment Gass!!🔥 & tagged friends", () => {
  const raw = [
    "Ketua OSIS SMA N 1 Mimika 2025",
    "",
    "[Data Tambahan Batch 1]",
    "Asal Sekolah/Kampus/Instansi: SMA N 1 Mimika",
    "Instagram: @anakpapua.id",
    "Link Twibbon IG: https://instagram.com/p/abc123",
    "Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id: Ya",
    'Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman: Ya',
    "3 Akun Teman yang Di-tag: @budi, @citra, @deni",
    "Bukti Follow & Komen Instagram: Terlampir di arsip panitia (rk-files)"
  ].join("\n");

  const parsed = parseApplicationMeta(raw);
  assert.equal(parsed.clean_experience, "Ketua OSIS SMA N 1 Mimika 2025");
  assert.equal(parsed.school_or_institution, "SMA N 1 Mimika");
  assert.equal(parsed.instagram_username, "@anakpapua.id");
  assert.equal(parsed.twibbon_url, "https://instagram.com/p/abc123");
  assert.equal(parsed.ig_followed, "Ya");
  assert.equal(parsed.ig_comment_confirmed, "Ya");
  assert.equal(parsed.ig_tagged_friends, "@budi, @citra, @deni");
  assert.ok(parsed.follow_proof_note.includes("Terlampir"));
});

test("buildApplicationsCsv flattens newlines, protects formulas, formats phone, and omits guardian contacts", () => {
  const csv = buildApplicationsCsv([
    {
      reference_code: "DDPE-ABC1234567",
      created_at: "2026-12-29T00:15:00+09:00",
      recruitment: { id: "r1", title: "DLDPE Batch 1", kind: "ambassador", pillar_id: "dldpe" },
      full_name: "Yohanes Papua",
      age: 16,
      birth_date: "2010-05-01",
      activity: "pelajar",
      regency: "Mimika",
      province: "Papua Tengah",
      email: "yohanes@example.test",
      whatsapp: "081234567890",
      interests: "Anti-hoaks\nKeamanan akun",
      motivation: "=SUM(1,2) Ingin berkontribusi\nuntuk literasi Papua",
      availability: "Siap bekerja sama dalam tim",
      skills: "Public speaking",
      experience: "OSIS\n\n[Data Tambahan Batch 1]\nAsal Sekolah/Kampus/Instansi: SMA YPPK\nInstagram: @yohanes_p\n3 Akun Teman yang Di-tag: @a, @b, @c",
      is_minor: true,
      guardian_name: "RAHASIA_ORTU",
      guardian_whatsapp: "089999999999",
      guardian_email: "ortu@secret.test",
      status: "submitted",
      internal_note: ""
    }
  ]);

  const lines = csv.split("\r\n");
  assert.equal(lines.length, 2, "must stay strictly 2 lines (header + 1 single-line row)");
  assert.ok(lines[1].includes("0812-3456-7890"), "preserves Indonesian leading zero as hyphenated text");
  assert.ok(lines[1].includes("Anti-hoaks | Keamanan akun"), "flattens internal newlines");
  assert.ok(lines[1].includes("'=SUM(1,2)"), "neutralizes formula injection");
  assert.ok(lines[1].includes("Ya (Wajib Izin Ortu)"));
  assert.ok(!csv.includes("RAHASIA_ORTU"), "never exports guardian name");
  assert.ok(!csv.includes("089999999999"), "never exports guardian whatsapp");
  assert.ok(!csv.includes("ortu@secret.test"), "never exports guardian email");
  assert.equal(formatPhoneText("+6281234567890"), "62-812-3456-7890");
});

test("applications-feed endpoint enforces secret token and filters by track", async () => {
  const prevToken = process.env.APPLICATIONS_FEED_TOKEN;
  const prevUrl = process.env.SUPABASE_URL;
  const prevAnon = process.env.SUPABASE_ANON_KEY;
  const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;

  try {
    process.env.APPLICATIONS_FEED_TOKEN = "secret-test-token-123";
    process.env.SUPABASE_URL = "https://project.test";
    process.env.SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

    const resUnauth = makeRes();
    await applicationsFeed({ method: "GET", query: { token: "wrong", track: "dldpe" } }, resUnauth);
    assert.equal(resUnauth.statusCode, 401);

    global.fetch = async () => new Response(JSON.stringify([
      {
        reference_code: "DDPE-1", created_at: "2026-12-29T01:00:00Z",
        recruitment: { id: "r1", title: "DLDPE", kind: "ambassador", pillar_id: "dldpe" },
        full_name: "Peserta Literasi", age: 17, birth_date: "2009-01-01", activity: "pelajar",
        regency: "Mimika", province: "Papua Tengah", email: "a@example.test", whatsapp: "081111111111",
        interests: "Literasi", motivation: "Semangat literasi digital", availability: "Siap",
        skills: "", experience: "", is_minor: true, status: "submitted", internal_note: ""
      },
      {
        reference_code: "DDPE-2", created_at: "2026-12-29T02:00:00Z",
        recruitment: { id: "r2", title: "DIDPE", kind: "ambassador", pillar_id: "didpe" },
        full_name: "Peserta Inovasi", age: 20, birth_date: "2006-01-01", activity: "mahasiswa",
        regency: "Jayapura", province: "Papua", email: "b@example.test", whatsapp: "082222222222",
        interests: "Inovasi", motivation: "Semangat inovasi digital", availability: "Siap",
        skills: "", experience: "", is_minor: false, status: "submitted", internal_note: ""
      }
    ]), { status: 200, headers: { "Content-Type": "application/json" } });

    const resDldpe = makeRes();
    await applicationsFeed({ method: "GET", query: { token: "secret-test-token-123", track: "dldpe" } }, resDldpe);
    assert.equal(resDldpe.statusCode, 200);
    assert.match(resDldpe.headers["content-type"], /text\/csv/i);
    assert.ok(resDldpe.body.includes("Peserta Literasi"));
    assert.ok(!resDldpe.body.includes("Peserta Inovasi"));

    const resDidpe = makeRes();
    await applicationsFeed({ method: "GET", query: { token: "secret-test-token-123", track: "didpe" } }, resDidpe);
    assert.equal(resDidpe.statusCode, 200);
    assert.ok(resDidpe.body.includes("Peserta Inovasi"));
    assert.ok(!resDidpe.body.includes("Peserta Literasi"));
  } finally {
    global.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.APPLICATIONS_FEED_TOKEN; else process.env.APPLICATIONS_FEED_TOKEN = prevToken;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = prevUrl;
    if (prevAnon === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = prevAnon;
    if (prevSvc === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
  }
});
