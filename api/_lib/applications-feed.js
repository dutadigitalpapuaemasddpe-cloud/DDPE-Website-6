"use strict";

const crypto = require("node:crypto");
const { config, rest, send } = require("./supabase");
const { buildApplicationsCsv } = require("./application-meta");

function tokenMatches(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Feed CSV terproteksi token untuk sinkronisasi langsung ke Google Sheets panitia (=IMPORTDATA).
// Privasi: kontak orang tua/wali tidak pernah dimuat ataupun dikirim oleh endpoint ini.
module.exports = async function applicationsFeed(req, res) {
  if (req.method !== "GET") {
    return send(res, 405, { error: "method_not_allowed" }, { Allow: "GET" });
  }
  const expectedToken = String(process.env.APPLICATIONS_FEED_TOKEN || "").trim();
  if (!expectedToken) {
    return send(res, 503, { error: "feed_not_configured" });
  }
  const providedToken = String((req.query && req.query.token) || "").trim();
  if (!tokenMatches(providedToken, expectedToken)) {
    return send(res, 401, { error: "unauthorized" });
  }

  const track = String((req.query && req.query.track) || "all").trim().toLowerCase();
  if (!["all", "dldpe", "didpe", "volunteer"].includes(track)) {
    return send(res, 400, { error: "invalid_track" });
  }

  try {
    config();
    const rows = await rest(
      "applications?select=id,reference_code,recruitment_id,recruitment:recruitments(id,title,kind,pillar_id,program_id),full_name,email,whatsapp,regency,province,age,birth_date,activity,interests,motivation,availability,skills,experience,school_or_institution,instagram_username,ig_tagged_friends,twibbon_url,ig_followed_confirmed,ig_comment_confirmed,wa_proof_planned,wa_proof_status,follow_proof_path,is_minor,status,internal_note,created_at&order=created_at.asc&limit=5000"
    );
    const filtered = (Array.isArray(rows) ? rows : []).filter((row) => {
      if (track === "all") return true;
      const rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
      if (!rec) return false;
      if (track === "volunteer") return rec.kind === "volunteer";
      return String(rec.pillar_id || "").toLowerCase() === track;
    });

    const csv = buildApplicationsCsv(filtered);
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    return res.end(csv);
  } catch (_error) {
    return send(res, 503, { error: "feed_unavailable" });
  }
};
