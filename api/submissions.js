"use strict";

const crypto = require("node:crypto");
const { config, rateFingerprint, readJson, rest, rpc, sameOrigin, send } = require("./_lib/supabase");
const { sendApplicationNotice } = require("./_lib/email");
const { ADULT_AGE, ageOn, parseBirthDate, witToday } = require("./_lib/age");

function clean(value, minimum, maximum) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length >= minimum && normalized.length <= maximum ? normalized : null;
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validKey(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

const GUARDIAN_RELATIONSHIPS = ["ayah", "ibu", "wali"];
const MAX_SUBMISSION_BYTES = 1200000;
const MAX_PROOF_BYTES = 700000;

function parseFollowProof(dataUri) {
  if (typeof dataUri !== "string" || !dataUri.trim()) return null;
  const match = dataUri.trim().match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return { error: "invalid_follow_proof" };
  const rawMime = match[1].toLowerCase();
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (!buffer.length || buffer.length > MAX_PROOF_BYTES) return { error: "follow_proof_too_large" };
  return { mime, ext, buffer };
}

async function uploadFollowProof(reference, proof) {
  if (!proof || !proof.buffer) return { saved: false, path: null };
  try {
    const settings = config();
    const safeRef = String(reference).replace(/[^A-Za-z0-9_-]/g, "");
    const objectPath = "induk/dokumen/pendaftaran/" + safeRef + "-bukti-follow." + proof.ext;
    const response = await fetch(settings.base + "/storage/v1/object/rk-files/" + objectPath, {
      method: "POST",
      headers: {
        apikey: settings.serviceKey,
        Authorization: "Bearer " + settings.serviceKey,
        "Content-Type": proof.mime,
        "x-upsert": "true"
      },
      body: proof.buffer,
      cache: "no-store"
    });
    return { saved: response.ok, path: response.ok ? "rk-files/" + objectPath : null };
  } catch (_error) {
    return { saved: false, path: null };
  }
}

function buildExperienceWithMeta(baseExperience, input, hasFollowProof) {
  const lines = [];
  const base = typeof baseExperience === "string" ? baseExperience.trim() : "";
  if (base) lines.push(base);
  const meta = [];
  const institution = clean(input.school_or_institution || "", 1, 160);
  const igUser = clean(input.instagram_username || "", 1, 80);
  const igTagged = clean(input.ig_tagged_friends || "", 1, 200);
  const twibbonUrl = clean(input.twibbon_url || "", 1, 300);
  if (institution) meta.push("Asal Sekolah/Kampus/Instansi: " + institution);
  if (igUser) meta.push("Instagram: " + (igUser.startsWith("@") ? igUser : "@" + igUser));
  if (twibbonUrl) meta.push("Link Twibbon IG: " + twibbonUrl);
  if (input.ig_followed_confirmed === true) meta.push("Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id: Ya");
  if (input.ig_comment_confirmed === true) meta.push('Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman: Ya');
  if (igTagged) meta.push("3 Akun Teman yang Di-tag: " + igTagged);
  if (hasFollowProof) meta.push("Bukti Follow & Komen Instagram: Terlampir di arsip panitia (rk-files)");
  if (meta.length) {
    lines.push("[Data Tambahan Batch 1]\n" + meta.join("\n"));
  }
  return lines.join("\n\n").slice(0, 3000);
}

// Mengembalikan { payload, age } atau { error }. Usia dihitung dari tanggal lahir terhadap hari ini di WIT;
// nilai "age" dari klien diabaikan. Batas usia per program ditegakkan di RPC (sumber kebenaran).
function applicationPayload(input) {
  const reference = witToday();
  const birthDate = parseBirthDate(input.birth_date, reference);
  const followProof = parseFollowProof(input.follow_proof_image);
  if (followProof && followProof.error) return { error: followProof.error };
  const rawExperience = input.experience === undefined ? "" : clean(input.experience, 0, 3000);
  const payload = {
    full_name: clean(input.full_name, 2, 120),
    email: typeof input.email === "string" ? input.email.trim().toLowerCase() : "",
    whatsapp: clean(input.whatsapp, 8, 32),
    regency: clean(input.regency, 2, 100),
    province: clean(input.province, 2, 100),
    birth_date: birthDate,
    activity: input.activity,
    interests: clean(input.interests, 2, 1000),
    motivation: clean(input.motivation, 20, 4000),
    availability: clean(input.availability, 2, 1500),
    skills: input.skills === undefined ? "" : clean(input.skills, 0, 2000),
    experience: rawExperience === null ? null : buildExperienceWithMeta(rawExperience, input, Boolean(followProof)),
    data_consent: input.data_consent === true,
    truthful_statement: input.truthful_statement === true
  };
  if (!birthDate) return { error: "invalid_birth_date" };
  const age = ageOn(birthDate, reference);
  if (age > 120) return { error: "invalid_birth_date" };
  if (!payload.full_name || !validEmail(payload.email) || !payload.whatsapp || !payload.regency || !payload.province ||
      !["pelajar", "mahasiswa", "bekerja", "lainnya"].includes(payload.activity) ||
      !payload.interests || !payload.motivation || !payload.availability || payload.skills === null || payload.experience === null ||
      !payload.data_consent || !payload.truthful_statement) return { error: "check_required_fields" };
  if (age < ADULT_AGE) {
    const guardian = {
      guardian_name: clean(input.guardian_name, 2, 120),
      guardian_relationship: typeof input.guardian_relationship === "string" ? input.guardian_relationship.trim().toLowerCase() : "",
      guardian_whatsapp: clean(input.guardian_whatsapp, 8, 32),
      guardian_email: input.guardian_email ? (validEmail(String(input.guardian_email).trim().toLowerCase()) ? String(input.guardian_email).trim().toLowerCase() : null) : "",
      guardian_consent: input.guardian_consent === true
    };
    if (!guardian.guardian_name || !GUARDIAN_RELATIONSHIPS.includes(guardian.guardian_relationship) || !guardian.guardian_whatsapp ||
        guardian.guardian_email === null || !guardian.guardian_consent) return { error: "guardian_required" };
    Object.assign(payload, guardian);
  }
  return { payload, age, followProof };
}

function partnershipPayload(input) {
  const payload = {
    organization_name: clean(input.organization_name, 2, 180),
    contact_name: clean(input.contact_name, 2, 120),
    email: typeof input.email === "string" ? input.email.trim().toLowerCase() : "",
    whatsapp: clean(input.whatsapp, 8, 32),
    collaboration_type: clean(input.collaboration_type, 2, 120),
    message: clean(input.message, 20, 4000),
    data_consent: input.data_consent === true
  };
  if (!payload.organization_name || !payload.contact_name || !validEmail(payload.email) || !payload.whatsapp ||
      !payload.collaboration_type || !payload.message || !payload.data_consent) return null;
  return payload;
}

module.exports = async function submissions(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" }, { Allow: "POST" });
  if (!sameOrigin(req)) return send(res, 403, { error: "origin_not_allowed" });

  let input;
  try {
    input = await readJson(req, MAX_SUBMISSION_BYTES);
    config();
  } catch (error) {
    const status = error.message === "payload_too_large" ? 413 : 503;
    return send(res, status, { error: status === 413 ? "payload_too_large" : "submission_service_not_configured" });
  }

  if (input.website) return send(res, 400, { error: "invalid_submission" });
  if (!validKey(input.submission_key)) return send(res, 400, { error: "invalid_submission" });

  const mode = input.kind;
  let result;
  let applicationData = null;
  let followProof = null;
  try {
    if (mode === "application") {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.recruitment_id || "")) {
        return send(res, 400, { error: "invalid_submission" });
      }
      const parsed = applicationPayload(input);
      if (parsed.error) return send(res, 400, { error: parsed.error });
      const payload = parsed.payload;
      followProof = parsed.followProof || null;
      applicationData = { ...payload, age: parsed.age };
      const fingerprint = rateFingerprint(req, "application:" + input.recruitment_id);
      result = await rpc("submit_ddpe_application", {
        p_recruitment_id: input.recruitment_id,
        p_submission_key: input.submission_key,
        p_payload: payload,
        p_fingerprint: fingerprint
      });
    } else if (mode === "partnership") {
      const payload = partnershipPayload(input);
      if (!payload) return send(res, 400, { error: "check_required_fields" });
      const fingerprint = rateFingerprint(req, "partnership");
      result = await rpc("submit_ddpe_partnership", {
        p_submission_key: input.submission_key,
        p_payload: payload,
        p_fingerprint: fingerprint
      });
    } else {
      return send(res, 400, { error: "invalid_submission" });
    }
  } catch (error) {
    const message = [error.code, error.dbMessage, error.message].filter(Boolean).join(" ");
    if (/rate_limited/i.test(message)) return send(res, 429, { error: "too_many_attempts" }, { "Retry-After": "60" });
    if (/recruitment_closed/i.test(message)) return send(res, 409, { error: "recruitment_closed" });
    if (/age_requirement_unconfirmed/i.test(message)) return send(res, 409, { error: "age_requirement_unconfirmed" });
    if (/age_requirement_not_met/i.test(message)) return send(res, 400, { error: "age_requirement_not_met" });
    if (/guardian_consent_required/i.test(message)) return send(res, 400, { error: "guardian_required" });
    if (/invalid_birth_date/i.test(message)) return send(res, 400, { error: "invalid_birth_date" });
    if (/duplicate key|applications_recruitment_email_idx/i.test(message)) return send(res, 409, { error: "already_submitted" });
    if (/server_not_configured|client_address_unavailable/i.test(message)) return send(res, 503, { error: "submission_service_not_configured" });
    return send(res, 503, { error: "submission_not_saved" });
  }

  const reference = typeof result === "string" ? result : Array.isArray(result) ? result[0] : "";
  if (!reference) return send(res, 503, { error: "submission_not_saved" });
  let notification = "not_applicable";
  let followProofSaved = false;
  if (mode === "application") {
    if (followProof) {
      const uploaded = await uploadFollowProof(reference, followProof);
      followProofSaved = uploaded.saved;
    }
    let recruitmentTitle = "Rekrutmen DDPE";
    try {
      const recruitments = await rest("recruitments?id=eq." + encodeURIComponent(input.recruitment_id) + "&select=title&limit=1");
      if (recruitments && recruitments[0] && recruitments[0].title) recruitmentTitle = recruitments[0].title;
    } catch (_error) {}
    const email = await sendApplicationNotice(reference, recruitmentTitle, applicationData || {});
    notification = email.status;
    if (email.status === "sent") {
      try {
        const applications = await rest("applications?reference_code=eq." + encodeURIComponent(reference) + "&select=id&limit=1");
        if (applications && applications[0]) {
          await rest("applications?id=eq." + encodeURIComponent(applications[0].id), {
            method: "PATCH", body: { notification_status: "sent" }, prefer: "return=minimal"
          });
        }
      } catch (_error) {
        // The application and email are already delivered; keep the submission successful.
      }
    }
  }
  const responseBody = { saved: true, reference, notification };
  if (followProof) responseBody.follow_proof_saved = followProofSaved;
  return send(res, 201, responseBody);
};