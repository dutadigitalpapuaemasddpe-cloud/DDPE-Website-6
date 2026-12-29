"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const engine = require(path.join(ROOT, "js", "twibbon-engine.js"));

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("detectInAppBrowser flags Instagram, Facebook, TikTok, LINE, WhatsApp, and Android WebView", () => {
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Instagram 320.0.0.15"),
    { isInApp: true, appName: "Instagram" }
  );
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 [FBAN/EMA;FBLC/id_ID]"),
    { isInApp: true, appName: "Facebook" }
  );
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (Linux; Android 14) BytedanceWebview/d8a21c6 TikTok"),
    { isInApp: true, appName: "TikTok" }
  );
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Line/14.2.0"),
    { isInApp: true, appName: "LINE" }
  );
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (Linux; Android 13) WhatsApp/2.24.1"),
    { isInApp: true, appName: "WhatsApp" }
  );
  assert.deepEqual(
    engine.detectInAppBrowser("Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 Chrome/121.0 Mobile Safari/537.36"),
    { isInApp: true, appName: "Browser Dalam Aplikasi" }
  );
});

test("detectInAppBrowser allows standard Chrome and Safari mobile browsers", () => {
  assert.equal(
    engine.detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1").isInApp,
    false
  );
  assert.equal(
    engine.detectInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.122 Mobile Safari/537.36").isInApp,
    false
  );
});

test("buildCaption preserves official DLDPE and DIDPE Batch 1 text and optional candidate name", () => {
  const dldpe = engine.buildCaption("dldpe", "Yohanes");
  assert.match(dldpe, /Halo! Saya Yohanes, siap bergabung sebagai calon Duta Literasi Digital Papua Emas \(DLDPE\) Batch 1\./);
  assert.match(dldpe, /Gass!!🔥/);
  assert.match(dldpe, /@ddpe\.id @dldpe\.id @didpe\.id/);
  assert.match(dldpe, /#DLDPEBatch1/);

  const didpe = engine.buildCaption("didpe", "");
  assert.match(didpe, /Halo! Saya siap bergabung sebagai calon Duta Inovasi Digital Papua Emas \(DIDPE\) Batch 1\./);
  assert.match(didpe, /#DIDPEBatch1/);
});

test("buildHelpWaUrl targets MinDDPE 085754264682 with pillar context", () => {
  const urlDidpe = engine.buildHelpWaUrl("didpe", true);
  assert.ok(urlDidpe.startsWith("https://wa.me/6285754264682?text="));
  const decodedDidpe = decodeURIComponent(urlDidpe.split("?text=")[1]);
  assert.match(decodedDidpe, /Halo MinDDPE! Saya kesulitan menyimpan Twibbon Duta Batch 1/);
  assert.match(decodedDidpe, /DIDPE/);

  const urlNeutral = engine.buildHelpWaUrl("dldpe", false);
  const decodedNeutral = decodeURIComponent(urlNeutral.split("?text=")[1]);
  assert.doesNotMatch(decodedNeutral, /\(DLDPE/);
});

test("official Twibbon frame PNG assets remain present on disk", () => {
  assert.ok(fs.existsSync(path.join(ROOT, engine.TRACKS.dldpe.frameUrl)));
  assert.ok(fs.existsSync(path.join(ROOT, engine.TRACKS.didpe.frameUrl)));
});

test("daftar.html keeps Twibbon inside the form with 3-layer save, non-blocking note, and success link to /twibbon", () => {
  const html = read("daftar.html");
  const js = read("js/apply-form.js");

  assert.match(html, /js\/twibbon-engine\.js/);
  assert.match(html, /id="batch1-twibbon-step"/);
  assert.match(html, /data-tw-inapp-banner/);
  assert.match(html, /data-tw-share/);
  assert.match(html, /data-tw-download/);
  assert.match(html, /data-tw-download-hint/);
  assert.match(html, /data-tw-result-img/);
  assert.match(html, /data-tw-copy-caption/);
  assert.match(html, /data-tw-help-link/);
  assert.match(html, /Mau kirim formulir dulu dan buat Twibbon nanti\?/);
  assert.match(html, /id="success-twibbon-link"/);
  assert.match(html, /Buka Halaman Twibbon Saja/);

  assert.match(js, /DDPETwibbonEngine\.create/);
  assert.match(js, /onBeforePickPhoto:\s*function\s*\(\)\s*\{\s*flushDraftSave\(\);/);
  assert.match(js, /twParams\.set\("pilar",\s*activeTrack\)/);
  assert.match(js, /"\/twibbon\?"\s*\+\s*twParams\.toString\(\)/);
});

test("twibbon.html and vercel.json provide standalone /twibbon page without form or login", () => {
  const html = read("twibbon.html");
  const pageJs = read("js/twibbon-page.js");
  const vercel = JSON.parse(read("vercel.json"));

  assert.match(html, /Twibbon Resmi Duta Batch 1/);
  assert.match(html, /js\/twibbon-engine\.js/);
  assert.match(html, /js\/twibbon-page\.js/);
  assert.match(html, /data-pilar="dldpe"/);
  assert.match(html, /data-pilar="didpe"/);
  assert.match(html, /data-tw-inapp-banner/);
  assert.match(html, /data-tw-share/);
  assert.match(html, /data-tw-download/);
  assert.match(html, /data-tw-result-img/);
  assert.match(html, /Belum mendaftar\? Buka formulir pendaftaran/);
  assert.doesNotMatch(html, /id="application-form"/);

  assert.match(pageJs, /params\.get\("pilar"\)/);
  assert.match(pageJs, /params\.get\("nama"\)/);
  assert.match(pageJs, /textContent\s*=\s*"Halo, "/);

  const hasRewrite = (vercel.rewrites || []).some(
    (r) => r.source === "/twibbon" && r.destination === "/twibbon.html"
  );
  assert.ok(hasRewrite, "vercel.json must rewrite /twibbon to /twibbon.html");
});

test("dashboard.html and js/dashboard.js expose panitia quick-copy Twibbon links and per-applicant WA sender", () => {
  const html = read("dashboard.html");
  const js = read("js/dashboard.js");

  assert.match(html, /id="rekap-twibbon-bar"/);
  assert.match(html, /id="copy-twibbon-all"/);
  assert.match(html, /id="copy-twibbon-dldpe"/);
  assert.match(html, /id="copy-twibbon-didpe"/);
  assert.match(html, /Salin Link Twibbon/);

  assert.match(js, /function buildTwibbonShareUrl/);
  assert.match(js, /function buildApplicantTwibbonWaUrl/);
  assert.match(js, /Kirim Link Twibbon via WA/);
  assert.match(js, /\[data-copy-twibbon\]/);
});
