"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");
// Kosakata status pendaftar pada database live (constraint applications_status_check).
const LIVE = ["submitted", "under_review", "shortlisted", "accepted", "rejected", "waitlisted"];

test("filter status pendaftar memakai kosakata status database live", () => {
  const select = html.slice(html.indexOf('id="application-status-filter"'), html.indexOf("</select>", html.indexOf('id="application-status-filter"')));
  const values = [...select.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== "semua");
  assert.deepEqual(values.slice().sort(), LIVE.slice().sort());
  const code = fs.readFileSync(path.join(root, "js/dashboard.js"), "utf8");
  for (const status of LIVE) assert.match(code, new RegExp("\\b" + status + ": \""), "ada label untuk " + status);
});

test("konten bawaan CMS tidak mengulang paragraf (judul butir tidak digabung dengan isinya)", () => {
  const defaults = require("../data/cms-defaults.json");
  for (const [page, value] of Object.entries(defaults)) {
    for (const section of value.sections) {
      for (const item of [section, ...section.cards]) {
        const parts = item.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
        for (let i = 0; i + 1 < parts.length; i += 1) {
          assert.ok(!(parts[i + 1].length > 20 && parts[i].endsWith(parts[i + 1])), page + " " + item.id + ": " + parts[i].slice(0, 60));
        }
      }
    }
  }
  const api = require("../api/_lib/cms");
  for (const [page, value] of Object.entries(defaults)) assert.ok(api.page(value), page + " tetap lolos validasi API");
});
