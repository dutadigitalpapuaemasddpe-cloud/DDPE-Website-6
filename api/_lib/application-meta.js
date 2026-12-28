"use strict";

const STATUS_LABELS = {
  submitted: "Baru",
  under_review: "Ditinjau",
  shortlisted: "Daftar Pendek",
  waitlisted: "Cadangan",
  accepted: "Diterima",
  rejected: "Ditolak"
};

const ACTIVITY_LABELS = {
  pelajar: "Pelajar (SMP/SMA/SMK)",
  mahasiswa: "Mahasiswa",
  bekerja: "Bekerja / Profesional Muda",
  lainnya: "Pemuda / Komunitas / Lainnya"
};

const META_MARKER = "[Data Tambahan Batch 1]";

function parseApplicationMeta(rawExperience) {
  const text = typeof rawExperience === "string" ? rawExperience : "";
  const idx = text.indexOf(META_MARKER);
  const result = {
    clean_experience: idx === -1 ? text.trim() : text.slice(0, idx).trim(),
    school_or_institution: "",
    instagram_username: "",
    twibbon_url: "",
    ig_followed: "",
    ig_comment_confirmed: "",
    ig_tagged_friends: "",
    follow_proof_note: ""
  };
  if (idx === -1) return result;
  const block = text.slice(idx + META_MARKER.length).trim();
  const lines = block.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("Asal Sekolah/Kampus/Instansi:")) {
      result.school_or_institution = line.slice("Asal Sekolah/Kampus/Instansi:".length).trim();
    } else if (line.startsWith("Instagram:")) {
      result.instagram_username = line.slice("Instagram:".length).trim();
    } else if (line.startsWith("Link Twibbon IG:")) {
      result.twibbon_url = line.slice("Link Twibbon IG:".length).trim();
    } else if (line.startsWith("Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id:")) {
      result.ig_followed = line.slice("Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id:".length).trim();
    } else if (line.startsWith('Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman:')) {
      result.ig_comment_confirmed = line.slice('Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman:'.length).trim();
    } else if (line.startsWith("3 Akun Teman yang Di-tag:")) {
      result.ig_tagged_friends = line.slice("3 Akun Teman yang Di-tag:".length).trim();
    } else if (line.startsWith("Bukti Follow & Komen Instagram:")) {
      result.follow_proof_note = line.slice("Bukti Follow & Komen Instagram:".length).trim();
    } else if (line.startsWith("Bukti Follow Instagram:")) {
      result.follow_proof_note = line.slice("Bukti Follow Instagram:".length).trim();
    }
  }
  return result;
}

function formatWitTimestamp(iso) {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return String(iso);
  const wit = new Date(time + 9 * 3600 * 1000);
  return wit.toISOString().slice(0, 16).replace("T", " ") + " WIT";
}

function formatPhoneText(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^0\d{7,14}$/.test(text)) {
    return text.slice(0, 4) + "-" + text.slice(4, 8) + "-" + text.slice(8);
  }
  if (/^\+62\d{7,14}$/.test(text)) {
    return "62-" + text.slice(3, 6) + "-" + text.slice(6, 10) + "-" + text.slice(10);
  }
  return text;
}

function flattenCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  text = text.replace(/\r?\n+/g, " | ").replace(/\s{2,}/g, " ").trim();
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function formatPillarLabel(row) {
  const rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
  const pillar = String((rec && rec.pillar_id) || "").toLowerCase();
  if (pillar === "dldpe") return "DLDPE (Literasi Digital)";
  if (pillar === "didpe") return "DIDPE (Inovasi Digital)";
  return (rec && rec.title) || row.recruitment_id || "";
}

const CSV_HEADERS = [
  "No Referensi",
  "Waktu Daftar (WIT)",
  "Jalur Program",
  "Nama Lengkap",
  "Usia",
  "Tanggal Lahir",
  "Aktivitas",
  "Asal Sekolah / Kampus / Instansi",
  "Kabupaten / Kota",
  "Provinsi",
  "Email",
  "Nomor WhatsApp",
  "Instagram",
  "Link Twibbon IG",
  "Follow 3 Akun IG",
  "Komen Gass!!🔥 & Tag 3 Teman",
  "3 Teman yang Di-tag",
  "Bukti Screenshot IG",
  "Minat Digital",
  "Motivasi Batch 1",
  "Ketersediaan & Kerja Tim",
  "Keterampilan",
  "Pengalaman Organisasi",
  "Usia <18 (Wajib Izin Ortu)",
  "Status Seleksi",
  "Catatan Internal Panitia"
];

// Privasi: kontak orang tua/wali (guardian_name, guardian_whatsapp, guardian_email) tidak pernah diekspor.
function buildApplicationsCsv(rows) {
  const lines = [CSV_HEADERS.map(flattenCell).join(",")];
  for (const row of rows || []) {
    const meta = parseApplicationMeta(row.experience);
    const cells = [
      row.reference_code || "",
      formatWitTimestamp(row.created_at),
      formatPillarLabel(row),
      row.full_name || "",
      row.age === null || row.age === undefined ? "" : String(row.age),
      row.birth_date || "",
      ACTIVITY_LABELS[row.activity] || row.activity || "",
      meta.school_or_institution,
      row.regency || "",
      row.province || "",
      row.email || "",
      formatPhoneText(row.whatsapp),
      meta.instagram_username,
      meta.twibbon_url,
      meta.ig_followed,
      meta.ig_comment_confirmed,
      meta.ig_tagged_friends,
      meta.follow_proof_note ? "Terlampir (Lihat di Dashboard)" : "Belum dilampirkan",
      row.interests || "",
      row.motivation || "",
      row.availability || "",
      row.skills || "",
      meta.clean_experience,
      row.is_minor ? "Ya (Wajib Izin Ortu)" : "Tidak",
      STATUS_LABELS[row.status] || row.status || "",
      row.internal_note || ""
    ];
    lines.push(cells.map(flattenCell).join(","));
  }
  return lines.join("\r\n");
}

module.exports = {
  ACTIVITY_LABELS,
  CSV_HEADERS,
  STATUS_LABELS,
  buildApplicationsCsv,
  flattenCell,
  formatPhoneText,
  formatPillarLabel,
  formatWitTimestamp,
  parseApplicationMeta
};
