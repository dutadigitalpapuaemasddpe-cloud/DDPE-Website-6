"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { publicEvent } = require("../api/_lib/cms");

const NOW = Date.parse("2026-12-03T12:00:00+09:00");
const at = (date, status) => publicEvent({ id: "e", date, status }, NOW).status;

test("kegiatan yang tanggalnya sudah lewat tidak lagi tampil sebagai Akan datang", () => {
  assert.equal(at("2026-11-11T11:11+09:00", "upcoming"), "completed");
  assert.equal(at("2026-12-02T23:59+09:00", "upcoming"), "completed");
  assert.equal(at("2026-12-03T00:00+09:00", "upcoming"), "upcoming", "hari ini masih dihitung akan datang");
  assert.equal(at("2026-12-20T09:00+09:00", "upcoming"), "upcoming");
  assert.equal(at("2026-12-20T09:00+09:00", "completed"), "completed", "pilihan pengurus dipertahankan");
});

test("data asli tidak diubah", () => {
  const event = { id: "e", date: "2026-11-11T11:11+09:00", status: "upcoming" };
  publicEvent(event, NOW);
  assert.equal(event.status, "upcoming");
});
