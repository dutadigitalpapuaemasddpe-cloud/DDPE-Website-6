"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { resolveApplicationFields, buildApplicationsCsv } = require("../api/_lib/application-meta");

const root = path.join(__dirname, "..");
const json = (status, payload) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const makeRes = () => ({ statusCode: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(v) { this.body = v ? String(v) : ""; } });

test("resolveApplicationFields merges legacy metadata and structured Batch 1 columns safely", () => {
  const legacy = resolveApplicationFields({
    experience: "OSIS\n\n[Data Tambahan Batch 1]\nAsal Sekolah/Kampus/Instansi: SMA N 2 Mimika\nInstagram: @lindaayu4762\n3 Akun Teman yang Di-tag: @a, @b, @c\nBukti Follow & Komen Instagram: Terlampir di arsip panitia (rk-files)",
    follow_proof_path: "rk-files/induk/dokumen/pendaftaran/DDPE-08092FC330-bukti-follow.jpg",
    wa_proof_status: "ada_screenshot_web"
  });
  assert.equal(legacy.school_or_institution, "SMA N 2 Mimika");
  assert.equal(legacy.instagram_username, "@lindaayu4762");
  assert.equal(legacy.has_legacy_screenshot, true);
  assert.equal(legacy.wa_proof_status, "ada_screenshot_web");
  assert.equal(legacy.clean_experience, "OSIS");

  const structured = resolveApplicationFields({
    experience: "Karang Taruna Timika",
    school_or_institution: "Universitas Cenderawasih",
    instagram_username: "@papuamuda",
    ig_tagged_friends: "@budi, @siti, @yohanes",
    twibbon_url: "https://instagram.com/p/xyz",
    ig_followed_confirmed: true,
    ig_comment_confirmed: true,
    wa_proof_planned: true,
    wa_proof_status: "diterima_wa"
  });
  assert.equal(structured.school_or_institution, "Universitas Cenderawasih");
  assert.equal(structured.instagram_username, "@papuamuda");
  assert.equal(structured.ig_tagged_friends, "@budi, @siti, @yohanes");
  assert.equal(structured.ig_followed, "Ya");
  assert.equal(structured.ig_comment_confirmed, "Ya");
  assert.equal(structured.wa_proof_planned, "Ya");
  assert.equal(structured.wa_proof_status, "diterima_wa");
  assert.equal(structured.wa_proof_label, "Bukti WA Diterima");

  const csv = buildApplicationsCsv([{
    reference_code: "DUTA-B1-005",
    created_at: "2026-12-29T13:00:00Z",
    recruitment: { id: "r1", title: "DLDPE Batch 1", kind: "ambassador", pillar_id: "dldpe" },
    full_name: "Peserta Baru",
    age: 19,
    birth_date: "2007-05-10",
    activity: "mahasiswa",
    regency: "Mimika",
    province: "Papua Tengah",
    email: "baru@example.test",
    whatsapp: "081234567890",
    school_or_institution: "Universitas Cenderawasih",
    instagram_username: "@papuamuda",
    ig_tagged_friends: "@budi, @siti, @yohanes",
    ig_followed_confirmed: true,
    ig_comment_confirmed: true,
    wa_proof_planned: true,
    wa_proof_status: "diterima_wa",
    interests: "Literasi digital",
    motivation: "Ingin berkontribusi untuk pemuda Papua Tengah",
    availability: "Siap aktif 3 bulan",
    skills: "Public speaking",
    experience: "Karang Taruna Timika",
    is_minor: false,
    status: "submitted",
    internal_note: ""
  }]);
  assert.ok(csv.includes("DUTA-B1-005"));
  assert.ok(csv.includes("Bukti WA Diterima"));
  assert.ok(csv.includes("Universitas Cenderawasih"));
});

test("submissions API accepts Batch 1 form without file upload and returns registration_id", async () => {
  const originalFetch = global.fetch;
  process.env.SUPABASE_URL = "https://project.test";
  process.env.SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  process.env.DDPE_RATE_LIMIT_SECRET = "x".repeat(40);
  delete process.env.RESEND_API_KEY;

  let capturedRpc = null;
  global.fetch = async (url, init) => {
    if (String(url).includes("/rpc/submit_ddpe_application")) {
      capturedRpc = JSON.parse(init.body);
      return json(200, "DUTA-B1-005");
    }
    return json(200, []);
  };

  try {
    const res = makeRes();
    await require("../api/submissions")({
      method: "POST",
      headers: { host: "ddpe.test", "x-forwarded-for": "203.0.113.21" },
      body: {
        kind: "application",
        recruitment_id: "57b1a0d9-1c35-4c27-8ff4-e5a37796fae3",
        submission_key: "33333333-3333-4333-8333-333333333333",
        full_name: "Calon Duta Baru",
        email: "calon.baru@example.test",
        whatsapp: "081234567890",
        regency: "Mimika",
        province: "Papua Tengah",
        birth_date: "2005-05-05",
        activity: "mahasiswa",
        school_or_institution: "STIE Jambatan Bulan",
        instagram_username: "calon_duta",
        ig_tagged_friends: "@teman1, @teman2, @teman3",
        ig_followed_confirmed: true,
        ig_comment_confirmed: true,
        wa_proof_planned: true,
        interests: "Literasi digital",
        motivation: "Ingin menjadi Duta Literasi Digital Papua Emas Batch 1.",
        availability: "Siap bekerja sama dalam tim.",
        skills: "Public speaking",
        experience: "BEM Kampus",
        data_consent: true,
        truthful_statement: true
      }
    }, res);
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.saved, true);
    assert.equal(body.reference, "DUTA-B1-005");
    assert.equal(body.registration_id, "DUTA-B1-005");
    assert.equal(capturedRpc.p_payload.school_or_institution, "STIE Jambatan Bulan");
    assert.equal(capturedRpc.p_payload.instagram_username, "@calon_duta");
    assert.equal(capturedRpc.p_payload.ig_tagged_friends, "@teman1, @teman2, @teman3");
    assert.equal(capturedRpc.p_payload.wa_proof_status, "menunggu_wa");
    assert.equal(capturedRpc.p_payload.experience, "BEM Kampus");
  } finally {
    global.fetch = originalFetch;
  }
});

test("admin API PATCH update_wa_proof_status enforces permission, validates status, and calls RPC", async () => {
  const originalFetch = global.fetch;
  process.env.SUPABASE_URL = "https://project.test";
  process.env.SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

  let rpcCall = null;
  global.fetch = async (url, init) => {
    if (String(url).endsWith("/auth/v1/user")) return json(200, { id: "11111111-1111-4111-8111-111111111111" });
    if (String(url).includes("/ddpe_permissions")) return json(200, [{ permission: "application_reviewer", scope_type: "organization", scope_id: null }]);
    if (String(url).includes("/rpc/update_ddpe_application_wa_proof")) {
      rpcCall = JSON.parse(init.body);
      return json(200, null);
    }
    return json(200, []);
  };

  try {
    const admin = require("../api/admin");
    const headers = { authorization: "Bearer token", host: "ddpe.test" };

    const bad = makeRes();
    await admin({ method: "PATCH", headers, body: { action: "update_wa_proof_status", id: "9609a30e-46d2-498e-871a-5002c21ef980", wa_proof_status: "asal_asalan" } }, bad);
    assert.equal(bad.statusCode, 400);

    const ok = makeRes();
    await admin({ method: "PATCH", headers, body: { action: "update_wa_proof_status", id: "9609a30e-46d2-498e-871a-5002c21ef980", wa_proof_status: "diterima_wa" } }, ok);
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).wa_proof_status, "diterima_wa");
    assert.equal(rpcCall.p_wa_proof_status, "diterima_wa");
  } finally {
    global.fetch = originalFetch;
  }
});

test("daftar.html & apply-form.js implement MinDDPE WA button, auto-save draft, and remove mandatory upload", () => {
  const html = fs.readFileSync(path.join(root, "daftar.html"), "utf8");
  const js = fs.readFileSync(path.join(root, "js/apply-form.js"), "utf8");
  assert.ok(html.includes("form-minddpe-link"));
  assert.ok(html.includes("success-minddpe-link"));
  assert.ok(html.includes("https://wa.me/6285754264682"));
  assert.ok(html.includes("Tidak perlu digabung jadi kolase dan tidak perlu dikompres."));
  assert.ok(html.includes("wa-proof-planned"));
  assert.ok(!html.includes("follow-proof-input"), "mandatory web screenshot upload must be removed");
  assert.ok(js.includes("ddpe_batch1_registration_draft_v1"));
  assert.ok(js.includes("visibilitychange"));
  assert.ok(js.includes("pagehide"));
  assert.ok(js.includes("beforeunload"));
  assert.ok(js.includes("6285754264682"));
});

test("dashboard.html & dashboard.js implement Rekap WA filter, full detail dialog, and normalized 62 WA links", () => {
  const html = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");
  const js = fs.readFileSync(path.join(root, "js/dashboard.js"), "utf8");
  assert.ok(html.includes('id="application-wa-proof-filter"'));
  assert.ok(html.includes('id="application-detail-dialog"'));
  assert.ok(html.includes('id="applications-state-banner"'));
  assert.ok(js.includes("update_wa_proof_status"));
  assert.ok(js.includes("normalizeWaPhone"));
  assert.ok(js.includes("ddpe-rekap-pendaftar.csv"));
});
