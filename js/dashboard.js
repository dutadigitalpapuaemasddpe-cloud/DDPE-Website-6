(function () {
  "use strict";

  var cfg = {};
  var client = null;
  var session = null;
  var permissionRows = [];
  var applicationRows = [];
  var currentView = "";
  var loginForm = document.getElementById("login-form");
  var loginFeedback = document.getElementById("login-feedback");
  var app = document.getElementById("dashboard-app");
  var login = document.getElementById("dashboard-login");
  var alert = document.getElementById("dashboard-alert");
  var articleForm = document.getElementById("article-form");
  var recruitmentForm = document.getElementById("recruitment-form");
  var permissionForm = document.getElementById("permission-form");
  var selectedImage = null;
  var editor = document.getElementById("article-editor");
  var previewUrl = "";

  function node(tag, value, className) {
    var element = document.createElement(tag);
    if (value !== undefined && value !== null) element.textContent = String(value);
    if (className) element.className = className;
    return element;
  }

  function setMessage(target, message, kind) {
    target.textContent = message;
    target.dataset.state = kind || "";
  }

  function has(permission) {
    return permissionRows.some(function (row) {
      if (row.permission !== permission) return false;
      if (["content_editor", "publisher", "partnership_reviewer"].includes(permission)) return row.scope_type === "organization" && row.scope_id === null;
      return true;
    });
  }

  function sessionToken() {
    return session && session.access_token;
  }

  async function adminRequest(path, options) {
    if (!sessionToken()) throw new Error("Sesi berakhir. Masuk kembali.");
    var response = await fetch(path, {
      method: options && options.method ? options.method : "GET",
      headers: {
        Authorization: "Bearer " + sessionToken(),
        ...(options && options.body ? { "Content-Type": "application/json" } : {})
      },
      body: options && options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store"
    });
    var payload = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var messages = {
        cms_conflict: "Konten sudah diubah pengurus lain. Muat ulang sebelum menyimpan.",
        slug_already_exists: "Slug sudah dipakai artikel lain. Ubah slug.",
        check_leadership_fields: "Periksa nama, jabatan, status, masa bakti, dan URL foto pengurus.",
        check_article_fields: "Periksa judul, slug, dan isi (minimal 20 karakter), serta batas panjang metadata.",
        quota_reached: "Kuota peserta yang diterima sudah penuh.",
        last_access_manager: "Izin pengelola terakhir tidak dapat dicabut.",
        application_not_found: "Pendaftar tidak ditemukan pada cakupan izin Anda.",
        forbidden: "Akun tidak memiliki izin untuk tindakan ini.",
        recruitment_outside_window: "Jadwal pembukaan belum dimulai atau sudah berakhir.",
        age_requirement_unconfirmed: "Isi batas usia resmi terlebih dahulu sebelum membuka pendaftaran.",
        check_recruitment_age: "Usia minimum di bawah batas program (DLDPE/DIDPE 14 tahun, AMEX 16 tahun).",
        age_requirement_below_program: "Usia minimum periode ini di bawah batas program. Edit dan perbaiki sebelum membuka.",
        guardian_consent_required: "Peserta di bawah 18 tahun tidak dapat diterima tanpa catatan persetujuan orang tua/wali.",
        check_recruitment_fields: "Periksa judul, deskripsi, syarat, program, kuota, dan batas usia.",
        check_recruitment_dates: "Tanggal tidak valid atau waktu tutup tidak setelah waktu mulai.",
        recruitment_not_found: "Periode pendaftaran tidak ditemukan.",
        article_not_draft: "Artikel ini bukan draf lagi (mungkin sudah diajukan atau diterbitkan). Muat ulang daftar lalu coba lagi.",
        media_reference_invalid: "Foto sampul tidak cocok dengan unggahan. Unggah ulang foto sampul.",
        revision_not_found: "Revisi tidak ditemukan atau sudah diproses. Muat ulang daftar.",
        article_not_submitted: "Ajukan draf terlebih dahulu sebelum diterbitkan.",
        revision_not_submitted: "Ajukan revisi terlebih dahulu sebelum diterbitkan."
      };
      throw new Error(messages[payload.error] || "Permintaan gagal. Periksa izin dan koneksi, lalu coba lagi.");
    }
    return payload;
  }

  function activateView(view) {
    currentView = view;
    document.querySelectorAll("[data-panel]").forEach(function (panel) { panel.hidden = panel.dataset.panel !== view; });
    document.querySelectorAll("[data-view]").forEach(function (button) { button.classList.toggle("is-active", button.dataset.view === view); });
    refreshView(view);
  }

  function renderPermissions(rows) {
    var list = document.getElementById("permission-list");
    list.replaceChildren();
    if (!rows.length) {
      list.appendChild(node("p", "Belum ada izin pada cakupan akun ini."));
      return;
    }
    rows.forEach(function (row) {
      var item = node("article", null, "site-admin-item");
      var details = node("div");
      details.appendChild(node("strong", row.email || row.user_id));
      details.appendChild(node("p", (row.office_title ? row.office_title + " · " : "") + row.permission + " · " + row.scope_type + (row.scope_id ? " / " + row.scope_id : "")));
      item.appendChild(details);
      if (row.user_id !== (session.user && session.user.id)) {
        var revoke = node("button", "Cabut izin", "site-button site-button-outline");
        revoke.type = "button";
        revoke.addEventListener("click", async function () {
          if (!window.confirm("Cabut izin " + row.permission + " dari akun ini?")) return;
          try {
            await adminRequest("/api/admin", { method: "POST", body: { action: "revoke_permission", id: row.id } });
            await refreshView("permissions");
          } catch (error) { setMessage(alert, error.message, "error"); }
        });
        item.appendChild(revoke);
      }
      list.appendChild(item);
    });
  }

  async function renderPermissionsView() {
    var result = await adminRequest("/api/admin?view=permissions");
    renderPermissions(result.permissions || []);
  }

  var ARTICLE_STATUS = { draft: "Draf", submitted: "Menunggu review", published: "Terbit", archived: "Diarsipkan", rejected: "Ditolak" };
  var articleStateLine = document.getElementById("article-state");

  function articleStatusLabel(status) { return ARTICLE_STATUS[status] || status || "Draf"; }

  // Tombol aksi mengikuti izin dan status artikel yang sedang dibuka.
  function syncArticleButtons() {
    var status = articleForm.dataset.status || "";
    var submit = document.getElementById("submit-article");
    var blocked = status === "submitted" || status === "archived";
    submit.disabled = blocked;
    submit.title = status === "submitted" ? "Sudah diajukan dan menunggu penerbit." : status === "archived" ? "Artikel diarsipkan." : "";
  }

  function setArticleState(text, status) {
    articleForm.dataset.status = status || "";
    articleStateLine.textContent = text;
    syncArticleButtons();
  }

  function showCoverPreview(url) {
    var preview = document.getElementById("article-image-preview");
    if (url) { preview.src = url; preview.hidden = false; } else { preview.hidden = true; }
  }

  function fillArticle(row, revision) {
    articleForm.elements.id.value = revision ? row.article_id : row.id || "";
    articleForm.elements.revision_id.value = revision ? row.id : "";
    articleForm.elements.title.value = row.title || "";
    articleForm.elements.slug.value = row.slug || "";
    articleForm.elements.excerpt.value = row.excerpt || "";
    articleForm.elements.category.value = row.category || "berita";
    articleForm.elements.cover_url.value = row.cover_url || "";
    articleForm.elements.cover_media_id.value = row.cover_media_id || "";
    articleForm.elements.cover_alt.value = row.cover_alt || "";
    articleForm.elements.body.value = row.body || "";
    editor.innerHTML = DDPEEditorial.clean(row.body || "");
    ["author","author_bio","cover_caption","meta_description"].forEach(k=>articleForm.elements[k].value=row[k] || "");
    articleForm.elements.tags.value=(row.tags || []).join(", ");
    articleForm.elements.slug.dataset.manual="true";
    selectedImage=null; document.getElementById("article-image").value="";
    showCoverPreview(row.cover_url || "");
    document.getElementById("seo-counter").textContent=(row.meta_description || "").length+" karakter · sasaran 120–160";
    articleForm.dataset.revisionArticle = revision ? row.article_id : "";
    setArticleState((revision ? "Mengedit revisi" : row.status === "published" ? "Mengedit artikel terbit (disimpan sebagai revisi)" : "Mengedit") + ": " + (row.title || "tanpa judul") + " · " + articleStatusLabel(row.status), row.status);
    setMessage(document.getElementById("article-feedback"), revision ? "Revisi dimuat. Simpan atau ajukan perubahan." : row.status === "published" ? "Perubahan pada artikel terbit disimpan sebagai revisi dan tidak tampil publik sebelum diterbitkan." : row.status === "submitted" ? "Artikel ini sedang menunggu review. Menyimpan akan mengembalikannya menjadi Draf; ajukan ulang setelahnya." : row.status === "archived" ? "Artikel ini diarsipkan. Menyimpan akan menjadikannya Draf (belum tampil publik)." : "Draf dimuat ke formulir.");
    var main = articleForm.closest(".redaksi-main");
    if (main && !main.hidden) articleForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function articleButton(label, className, handler) {
    var button = node("button", label, "site-button " + className);
    button.type = "button";
    button.addEventListener("click", handler);
    return button;
  }

  async function reloadArticles() { renderArticles(await adminRequest("/api/admin?view=articles")); }

  function renderArticles(result) {
    var list = document.getElementById("article-list");
    var revisions = document.getElementById("revision-list");
    list.replaceChildren();
    revisions.replaceChildren();
    (result.articles || []).forEach(function (article) {
      var item = node("article", null, "site-admin-item redaksi-item");
      var meta = node("div", null, "redaksi-item-main");
      meta.appendChild(node("strong", article.title));
      meta.appendChild(node("span", articleStatusLabel(article.status), "redaksi-badge redaksi-badge-" + article.status));
      if (article.legacy_id) meta.appendChild(node("p", "ID lama: " + article.legacy_id));
      item.appendChild(meta);
      var actions = node("div", null, "redaksi-item-actions");
      if (has("content_editor")) actions.appendChild(articleButton(article.status === "published" ? "Edit (revisi)" : "Edit", "site-button-outline", function () { fillArticle(article, false); }));
      actions.appendChild(articleButton("Preview", "site-button-outline", function () { openPreview(article); }));
      if (article.status === "submitted" && has("publisher")) {
        var publish = articleButton("Terbitkan", "site-button-primary", async function () {
          if (!window.confirm("Terbitkan “" + article.title + "” ke situs publik sekarang?")) return;
          publish.disabled = true;
          try {
            await adminRequest("/api/admin", { method: "POST", body: { action: "publish_article", id: article.id } });
            setMessage(alert, "Berita diterbitkan.", "success");
            await reloadArticles();
          } catch (error) { publish.disabled = false; setMessage(alert, error.message, "error"); }
        });
        actions.appendChild(publish);
      }
      if (has("publisher") && article.status !== "archived") {
        actions.appendChild(articleButton("Arsipkan", "site-button-outline", async function () {
          if (!window.confirm("Arsipkan berita ini dari halaman publik?")) return;
          try { await adminRequest("/api/admin", { method: "POST", body: { action: "archive_article", id: article.id } }); await refreshView("articles"); }
          catch (err) { setMessage(alert, err.message, "error"); }
        }));
      }
      item.appendChild(actions);
      list.appendChild(item);
    });
    (result.revisions || []).forEach(function (revision) {
      var item = node("article", null, "site-admin-item redaksi-item");
      var meta = node("div", null, "redaksi-item-main");
      meta.appendChild(node("strong", revision.title));
      meta.appendChild(node("span", articleStatusLabel(revision.status), "redaksi-badge redaksi-badge-" + revision.status));
      meta.appendChild(node("p", "Revisi dari artikel terbit"));
      item.appendChild(meta);
      var actions = node("div", null, "redaksi-item-actions");
      actions.appendChild(articleButton("Tinjau", "site-button-outline", function () { fillArticle(revision, true); }));
      actions.appendChild(articleButton("Preview", "site-button-outline", function () { openPreview(revision); }));
      if (revision.status === "draft" && has("content_editor")) {
        actions.appendChild(articleButton("Ajukan", "site-button-outline", async function () {
          try {
            await adminRequest("/api/admin", { method: "POST", body: { action: "submit_article", revision_id: revision.id } });
            await reloadArticles();
          } catch (error) { setMessage(alert, error.message, "error"); }
        }));
      }
      if (revision.status === "submitted" && has("publisher")) {
        var publishRevision = articleButton("Terbitkan revisi", "site-button-primary", async function () {
          if (!window.confirm("Terbitkan revisi “" + revision.title + "”? Versi publik akan diganti.")) return;
          publishRevision.disabled = true;
          try {
            await adminRequest("/api/admin", { method: "POST", body: { action: "publish_article", id: revision.article_id, revision_id: revision.id } });
            setMessage(alert, "Revisi artikel diterbitkan.", "success");
            await reloadArticles();
          } catch (error) { publishRevision.disabled = false; setMessage(alert, error.message, "error"); }
        });
        actions.appendChild(publishRevision);
      }
      item.appendChild(actions);
      revisions.appendChild(item);
    });
    if (!list.childElementCount) list.appendChild(node("p", "Belum ada artikel yang tersimpan. Klik Artikel baru untuk mulai menulis."));
    if (!revisions.childElementCount) revisions.appendChild(node("p", "Belum ada revisi."));
  }

  var WIT_OFFSET_MS = 9 * 3600 * 1000;
  var recruitmentFeedback = document.getElementById("recruitment-feedback");
  var recruitmentState = document.getElementById("recruitment-state");
  var recruitmentTrack = document.getElementById("recruitment-track");
  var recruitmentTracks = {
    dldpe: { kind: "ambassador", pillar_id: "dldpe", program_id: "", min_age: 14 },
    didpe: { kind: "ambassador", pillar_id: "didpe", program_id: "", min_age: 14 },
    amex: { kind: "volunteer", pillar_id: "", program_id: "amex", min_age: 16 }
  };
  var CUSTOM_MIN_AGE = 14;

  function trackMinAge() {
    var preset = recruitmentTracks[recruitmentTrack.value];
    return preset ? preset.min_age : CUSTOM_MIN_AGE;
  }

  function toWitInput(iso) {
    if (!iso) return "";
    var time = Date.parse(iso);
    return Number.isNaN(time) ? "" : new Date(time + WIT_OFFSET_MS).toISOString().slice(0, 16);
  }

  function formatWit(iso) {
    return iso ? new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jayapura" }) + " WIT" : "";
  }

  function recruitmentStatus(row) {
    var now = Date.now();
    var starts = row.opens_at ? Date.parse(row.opens_at) : null;
    var ends = row.closes_at ? Date.parse(row.closes_at) : null;
    if (row.status === "open") {
      if (starts !== null && starts > now) return { label: "Terjadwal", live: false, note: "Status Terbuka, tetapi belum mulai. Tampil di publik pada " + formatWit(row.opens_at) + "." };
      if (ends !== null && ends <= now) return { label: "Berakhir", live: false, note: "Jadwal sudah lewat. Pendaftaran baru ditolak server." };
      return { label: "Terbuka", live: true, note: "Tampil di publik dan menerima pendaftaran." };
    }
    if (row.status === "closed") return { label: "Ditutup", live: false, note: "Tidak tampil di publik. Pendaftaran baru ditolak server." };
    return { label: "Draf", live: false, note: "Belum dibuka. Tidak tampil di publik." };
  }

  function setTrackFromRow(row) {
    var track = "custom";
    if (row.kind === "ambassador" && row.pillar_id === "dldpe" && !row.program_id) track = "dldpe";
    else if (row.kind === "ambassador" && row.pillar_id === "didpe" && !row.program_id) track = "didpe";
    else if (row.kind === "volunteer" && row.program_id === "amex" && !row.pillar_id) track = "amex";
    recruitmentTrack.value = track;
  }

  function applyTrack(forceDefault) {
    var preset = recruitmentTracks[recruitmentTrack.value];
    if (!preset) return;
    recruitmentForm.elements.kind.value = preset.kind;
    recruitmentForm.elements.pillar_id.value = preset.pillar_id;
    recruitmentForm.elements.program_id.value = preset.program_id;
    var minAge = recruitmentForm.elements.minimum_age;
    minAge.min = preset.min_age;
    if (!minAge.value || Number(minAge.value) < preset.min_age || forceDefault) minAge.value = preset.min_age;
  }

  function describeRecruitment(row) {
    if (!row) return "Periode baru: tersimpan sebagai draf dan belum tampil di publik.";
    var state = recruitmentStatus(row);
    return "Status: " + state.label + ". " + state.note;
  }

  function resetRecruitmentForm() {
    recruitmentForm.reset();
    recruitmentForm.elements.id.value = "";
    recruitmentTrack.value = "dldpe";
    applyTrack(true);
    recruitmentState.textContent = describeRecruitment(null);
    setMessage(recruitmentFeedback, "");
  }

  function fillRecruitment(row) {
    recruitmentForm.elements.id.value = row.id;
    recruitmentForm.elements.kind.value = row.kind;
    recruitmentForm.elements.title.value = row.title;
    recruitmentForm.elements.pillar_id.value = row.pillar_id || "";
    recruitmentForm.elements.program_id.value = row.program_id || "";
    recruitmentForm.elements.scope.value = row.scope || "";
    recruitmentForm.elements.requirements.value = row.requirements || "";
    recruitmentForm.elements.opens_at.value = toWitInput(row.opens_at);
    recruitmentForm.elements.closes_at.value = toWitInput(row.closes_at);
    recruitmentForm.elements.accepted_quota.value = row.accepted_quota === null ? "" : row.accepted_quota;
    recruitmentForm.elements.minimum_age.value = row.minimum_age === null ? "" : row.minimum_age;
    recruitmentForm.elements.result_instructions.value = row.result_instructions || "";
    setTrackFromRow(row);
    recruitmentForm.elements.minimum_age.min = trackMinAge();
    recruitmentState.textContent = describeRecruitment(row);
    setMessage(recruitmentFeedback, "Periode dimuat ke formulir. Ubah lalu pilih Simpan.");
    recruitmentForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function recruitmentAction(button, action, row, confirmText, busyText, doneText) {
    if (!window.confirm(confirmText)) return;
    var label = button.textContent;
    button.disabled = true;
    button.textContent = busyText;
    setMessage(recruitmentFeedback, busyText);
    try {
      await adminRequest("/api/admin", { method: "POST", body: { action: action, id: row.id } });
      await refreshView("recruitments");
      setMessage(recruitmentFeedback, doneText + " “" + row.title + "”.", "success");
    } catch (error) {
      button.disabled = false;
      button.textContent = label;
      setMessage(recruitmentFeedback, error.message, "error");
    }
  }

  function renderRecruitments(rows) {
    var list = document.getElementById("recruitment-list");
    list.replaceChildren();
    (rows || []).forEach(function (row) {
      var state = recruitmentStatus(row);
      var item = node("article", null, "site-admin-item recruitment-item");
      var details = node("div");
      var heading = node("strong", row.title);
      details.appendChild(heading);
      details.appendChild(node("span", state.label, "recruitment-badge recruitment-badge-" + (state.live ? "open" : row.status === "closed" || state.label === "Berakhir" ? "closed" : "draft")));
      details.appendChild(node("p", state.note));
      var schedule = row.opens_at || row.closes_at
        ? "Jadwal: " + (row.opens_at ? formatWit(row.opens_at) : "segera") + " – " + (row.closes_at ? formatWit(row.closes_at) : "tanpa batas")
        : "Jadwal belum ditetapkan";
      details.appendChild(node("p", (row.kind === "volunteer" ? "Relawan" : "Duta") + " · " + schedule + " · usia minimum: " + (row.minimum_age === null ? "belum ditentukan" : row.minimum_age) + " · kuota: " + (row.accepted_quota === null ? "tidak ditetapkan" : row.accepted_quota)));
      item.appendChild(details);
      var actions = node("div", null, "recruitment-actions");
      var edit = node("button", "Edit", "site-button site-button-outline");
      edit.type = "button";
      edit.addEventListener("click", function () { fillRecruitment(row); });
      actions.appendChild(edit);
      if (row.status !== "open" && has("publisher")) {
        var open = node("button", "Buka", "site-button site-button-primary");
        open.type = "button";
        open.addEventListener("click", function () {
          recruitmentAction(open, "publish_recruitment", row,
            "Buka pendaftaran “" + row.title + "”? Formulir langsung tampil di situs publik sesuai jadwal.",
            "Membuka…", "Pendaftaran dibuka:");
        });
        actions.appendChild(open);
      }
      if (row.status === "open" && has("publisher")) {
        var close = node("button", "Tutup", "site-button site-button-outline");
        close.type = "button";
        close.addEventListener("click", function () {
          recruitmentAction(close, "close_recruitment", row,
            "Tutup pendaftaran “" + row.title + "” sekarang? Pendaftaran baru akan ditolak.",
            "Menutup…", "Pendaftaran ditutup:");
        });
        actions.appendChild(close);
      }
      item.appendChild(actions);
      list.appendChild(item);
    });
    if (!list.childElementCount) list.appendChild(node("p", "Belum ada periode pendaftaran."));
  }

  // Label untuk kosakata status di database live.
  var APPLICATION_STATUS = { submitted: "Baru", under_review: "Ditinjau", shortlisted: "Daftar pendek", waitlisted: "Cadangan", accepted: "Diterima", rejected: "Ditolak" };
  var WA_PROOF_STATUS = { menunggu_wa: "Menunggu WA", diterima_wa: "Bukti WA Diterima", perlu_dilengkapi: "Perlu Dilengkapi", ada_screenshot_web: "Ada Screenshot Web" };
  var ACTIVITY_LABEL = { pelajar: "Pelajar (SMP/SMA/SMK)", mahasiswa: "Mahasiswa", bekerja: "Bekerja / Profesional Muda", lainnya: "Pemuda / Komunitas / Lainnya" };
  var PARTNERSHIP_STATUS = { submitted: "Baru", under_review: "Ditinjau", contacted: "Sudah dihubungi", archived: "Ditutup" };
  var COMMENT_STATUS = { approved: "Tampil di situs", rejected: "Belum ditampilkan" };
  var applicationsLoadError = "";

  function normalizeWaPhone(raw) {
    var digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("0")) return "62" + digits.slice(1);
    if (digits.startsWith("8")) return "62" + digits;
    return digits;
  }

  function buildTwibbonShareUrl(pilar, fullName) {
    var base = "https://www.ddpe.my.id/twibbon";
    var qs = new URLSearchParams();
    var p = String(pilar || "").trim().toLowerCase();
    if (p === "dldpe" || p === "didpe") qs.set("pilar", p);
    var cleanName = String(fullName || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);
    if (cleanName) qs.set("nama", cleanName);
    var qStr = qs.toString();
    return qStr ? base + "?" + qStr : base;
  }

  function buildApplicantTwibbonWaUrl(row) {
    var phone = normalizeWaPhone(row && row.whatsapp);
    if (!phone) return "";
    var rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
    var pillar = rec && rec.pillar_id ? String(rec.pillar_id).toLowerCase() : "";
    var pillarLabel = pillar === "didpe" ? "DIDPE" : pillar === "dldpe" ? "DLDPE" : "Duta Batch 1";
    var twibbonUrl = buildTwibbonShareUrl(pillar, row.full_name);
    var text = [
      "Halo " + (row.full_name || "Kak") + "! Terima kasih sudah mendaftar Duta Digital Papua Emas Batch 1 (ID: " + (row.reference_code || "-") + ").",
      "",
      "Bila belum sempat membuat atau menyimpan Twibbon resmi " + pillarLabel + ", kamu bisa langsung pasangkan fotomu tanpa isi ulang formulir lewat tautan khusus berikut:",
      twibbonUrl,
      "",
      "Tips: buka link lewat Chrome atau Safari agar gambar langsung tersimpan ke Galeri. Terima kasih! — MinDDPE"
    ].join("\n");
    return "https://wa.me/" + phone + "?text=" + encodeURIComponent(text);
  }

  function parseBatch1Meta(rawExperience) {
    var text = typeof rawExperience === "string" ? rawExperience : "";
    var marker = "[Data Tambahan Batch 1]";
    var idx = text.indexOf(marker);
    var out = {
      cleanExperience: idx === -1 ? text.trim() : text.slice(0, idx).trim(),
      school: "",
      instagram: "",
      twibbon: "",
      igFollowed: "",
      igComment: "",
      igTagged: "",
      proofNote: ""
    };
    if (idx === -1) return out;
    text.slice(idx + marker.length).trim().split(/\r?\n/).forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) return;
      if (line.indexOf("Asal Sekolah/Kampus/Instansi:") === 0) out.school = line.slice("Asal Sekolah/Kampus/Instansi:".length).trim();
      else if (line.indexOf("Instagram:") === 0) out.instagram = line.slice("Instagram:".length).trim();
      else if (line.indexOf("Link Twibbon IG:") === 0) out.twibbon = line.slice("Link Twibbon IG:".length).trim();
      else if (line.indexOf("Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id:") === 0) out.igFollowed = line.slice("Konfirmasi Follow @ddpe.id, @dldpe.id, @didpe.id:".length).trim();
      else if (line.indexOf('Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman:') === 0) out.igComment = line.slice('Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman:'.length).trim();
      else if (line.indexOf("3 Akun Teman yang Di-tag:") === 0) out.igTagged = line.slice("3 Akun Teman yang Di-tag:".length).trim();
      else if (line.indexOf("Bukti Follow & Komen Instagram:") === 0) out.proofNote = line.slice("Bukti Follow & Komen Instagram:".length).trim();
      else if (line.indexOf("Bukti Follow Instagram:") === 0) out.proofNote = line.slice("Bukti Follow Instagram:".length).trim();
    });
    return out;
  }

  function resolveApplicationRow(row) {
    var meta = parseBatch1Meta(row.experience);
    var hasLegacyProof = Boolean(row.follow_proof_path || meta.proofNote);
    var waStatus = row.wa_proof_status || (hasLegacyProof ? "ada_screenshot_web" : "menunggu_wa");
    if (!WA_PROOF_STATUS[waStatus]) waStatus = "menunggu_wa";
    var igFollowed = typeof row.ig_followed_confirmed === "boolean"
      ? (row.ig_followed_confirmed ? "Ya" : "Tidak")
      : (meta.igFollowed || "-");
    var igComment = typeof row.ig_comment_confirmed === "boolean"
      ? (row.ig_comment_confirmed ? "Ya" : "Tidak")
      : (meta.igComment || "-");
    var waPlanned = typeof row.wa_proof_planned === "boolean"
      ? (row.wa_proof_planned ? "Ya" : "Tidak")
      : "-";
    return {
      school: row.school_or_institution || meta.school || "",
      instagram: row.instagram_username || meta.instagram || "",
      twibbon: row.twibbon_url || meta.twibbon || "",
      igFollowed: igFollowed,
      igComment: igComment,
      igTagged: row.ig_tagged_friends || meta.igTagged || "",
      waPlanned: waPlanned,
      cleanExperience: meta.cleanExperience,
      hasLegacyProof: hasLegacyProof,
      waStatus: waStatus
    };
  }

  function setApplicationsBanner(message, stateKind, showRetry) {
    var banner = document.getElementById("applications-state-banner");
    if (!banner) return;
    banner.replaceChildren();
    if (!message) {
      banner.hidden = true;
      banner.dataset.state = "";
      return;
    }
    banner.hidden = false;
    banner.dataset.state = stateKind || "";
    banner.appendChild(node("span", message));
    if (showRetry) {
      var retry = node("button", "Coba Muat Ulang", "site-button site-button-outline rekap-mini-btn");
      retry.type = "button";
      retry.addEventListener("click", function () { refreshView("applications"); });
      banner.appendChild(retry);
    }
  }

  function renderApplicationsSummary(rows) {
    var box = document.getElementById("applications-summary");
    if (!box) return;
    box.replaceChildren();
    if (!rows.length) {
      box.hidden = true;
      return;
    }
    var counts = { total: rows.length, dldpe: 0, didpe: 0, diterima: 0, menunggu: 0, legacy: 0 };
    rows.forEach(function (row) {
      var rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
      var pillar = rec && String(rec.pillar_id || "").toLowerCase();
      if (pillar === "dldpe") counts.dldpe += 1;
      if (pillar === "didpe") counts.didpe += 1;
      var info = resolveApplicationRow(row);
      if (info.waStatus === "diterima_wa") counts.diterima += 1;
      else if (info.waStatus === "menunggu_wa") counts.menunggu += 1;
      if (info.hasLegacyProof) counts.legacy += 1;
    });
    [
      { num: counts.total, label: "Total Pendaftar" },
      { num: counts.dldpe, label: "DLDPE (Literasi)" },
      { num: counts.didpe, label: "DIDPE (Inovasi)" },
      { num: counts.diterima, label: "Bukti WA Diterima" },
      { num: counts.legacy, label: "Screenshot Web (Lama)" },
      { num: counts.menunggu, label: "Menunggu WA" }
    ].forEach(function (stat) {
      var card = node("div", null, "rekap-stat");
      card.append(node("strong", stat.num), node("span", stat.label));
      box.appendChild(card);
    });
    box.hidden = false;
  }

  async function saveWaProofStatus(row, nextStatus, selectEl, hintEl) {
    var previous = resolveApplicationRow(row).waStatus;
    selectEl.disabled = true;
    if (hintEl) { hintEl.textContent = "Menyimpan…"; hintEl.dataset.state = ""; }
    try {
      await adminRequest("/api/admin", {
        method: "PATCH",
        body: { action: "update_wa_proof_status", id: row.id, wa_proof_status: nextStatus }
      });
      row.wa_proof_status = nextStatus;
      selectEl.dataset.waStatus = nextStatus;
      if (hintEl) { hintEl.textContent = "Tersimpan ✓"; hintEl.dataset.state = "success"; }
      renderApplicationsSummary(applicationRows);
    } catch (error) {
      selectEl.value = previous;
      selectEl.dataset.waStatus = previous;
      if (hintEl) { hintEl.textContent = error.message || "Gagal menyimpan."; hintEl.dataset.state = "error"; }
      setMessage(alert, error.message, "error");
    } finally {
      selectEl.disabled = false;
    }
  }

  function makeWaProofSelect(row, hintEl) {
    var info = resolveApplicationRow(row);
    var select = document.createElement("select");
    select.className = "rekap-wa-select";
    select.setAttribute("aria-label", "Status bukti WA untuk " + row.full_name);
    var options = [
      ["menunggu_wa", "Menunggu WA"],
      ["diterima_wa", "Bukti WA Diterima"],
      ["perlu_dilengkapi", "Perlu Dilengkapi"]
    ];
    if (info.hasLegacyProof || info.waStatus === "ada_screenshot_web") {
      options.unshift(["ada_screenshot_web", "Ada Screenshot Web"]);
    }
    options.forEach(function (pair) { select.add(new Option(pair[1], pair[0])); });
    select.value = info.waStatus;
    select.dataset.waStatus = info.waStatus;
    select.addEventListener("change", function () {
      saveWaProofStatus(row, select.value, select, hintEl);
    });
    return select;
  }

  function appendDetailKv(dl, label, valueNodeOrText) {
    var box = node("div", null, "rekap-kv");
    box.appendChild(node("dt", label));
    var dd = node("dd");
    if (valueNodeOrText instanceof Node) dd.appendChild(valueNodeOrText);
    else dd.textContent = valueNodeOrText === undefined || valueNodeOrText === null || valueNodeOrText === "" ? "-" : String(valueNodeOrText);
    box.appendChild(dd);
    dl.appendChild(box);
  }

  function openApplicationDetail(row, autoLoadProof) {
    var dialog = document.getElementById("application-detail-dialog");
    var body = document.getElementById("rekap-detail-body");
    var refEl = document.getElementById("rekap-detail-ref");
    var titleEl = document.getElementById("rekap-detail-title");
    if (!dialog || !body) return;

    var rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
    var info = resolveApplicationRow(row);
    refEl.textContent = row.reference_code + " · " + (rec ? rec.title : "Rekrutmen DDPE");
    titleEl.textContent = row.full_name;
    body.replaceChildren();

    var dl = node("dl", null, "rekap-detail-grid");
    appendDetailKv(dl, "ID Pendaftaran", row.reference_code);
    appendDetailKv(dl, "Tanggal / Waktu Daftar (WIT)", row.created_at ? formatWit(row.created_at) : "-");
    appendDetailKv(dl, "Pilihan Program / Pilar", rec ? (rec.pillar_id ? String(rec.pillar_id).toUpperCase() + " — " + rec.title : rec.title) : "-");
    appendDetailKv(dl, "Status Seleksi", APPLICATION_STATUS[row.status] || row.status);
    appendDetailKv(dl, "Nama Lengkap", row.full_name);
    appendDetailKv(dl, "Tanggal Lahir & Usia", (row.birth_date || "-") + " (" + row.age + " tahun saat mendaftar)");
    appendDetailKv(dl, "Aktivitas", ACTIVITY_LABEL[row.activity] || row.activity || "-");
    appendDetailKv(dl, "Asal Sekolah / Kampus / Instansi", info.school || "-");
    appendDetailKv(dl, "Domisili", (row.regency || "-") + ", " + (row.province || "-"));
    appendDetailKv(dl, "Email", row.email);
    appendDetailKv(dl, "No. WhatsApp", row.whatsapp);

    if (info.instagram) {
      var handle = info.instagram.replace(/^@+/, "");
      var igLink = node("a", "@" + handle);
      igLink.href = "https://instagram.com/" + encodeURIComponent(handle);
      igLink.target = "_blank";
      igLink.rel = "noopener noreferrer";
      appendDetailKv(dl, "Username Instagram", igLink);
    } else {
      appendDetailKv(dl, "Username Instagram", "-");
    }

    appendDetailKv(dl, "3 Akun Teman yang Di-tag", info.igTagged || "-");
    appendDetailKv(dl, "Konfirmasi Follow 3 IG (@ddpe.id, @dldpe.id, @didpe.id)", info.igFollowed);
    appendDetailKv(dl, 'Konfirmasi Komen "Gass!!🔥" & Tag 3 Teman', info.igComment);
    appendDetailKv(dl, "Konfirmasi Kirim Bukti ke WA MinDDPE", info.waPlanned);

    if (info.twibbon && /^https?:\/\//i.test(info.twibbon)) {
      var twLink = node("a", info.twibbon);
      twLink.href = info.twibbon;
      twLink.target = "_blank";
      twLink.rel = "noopener noreferrer";
      appendDetailKv(dl, "Twibbon / Link Postingan", twLink);
    } else {
      appendDetailKv(dl, "Twibbon / Link Postingan", info.twibbon || "-");
    }
    body.appendChild(dl);

    // Full essay answers
    var essaySec = node("div", null, "rekap-detail-section");
    essaySec.appendChild(node("h4", "Jawaban Lengkap Formulir"));
    var essayDl = node("dl", null, "rekap-detail-grid");
    appendDetailKv(essayDl, "Minat Digital", row.interests);
    appendDetailKv(essayDl, "Motivasi Batch 1", row.motivation);
    appendDetailKv(essayDl, "Ketersediaan & Kerja Tim", row.availability);
    appendDetailKv(essayDl, "Keterampilan", row.skills || "-");
    appendDetailKv(essayDl, "Pengalaman Organisasi / Komunitas", info.cleanExperience || "-");
    essaySec.appendChild(essayDl);
    body.appendChild(essaySec);

    if (row.is_minor) {
      var guardianSec = node("div", null, "rekap-detail-section");
      var guardianRelation = { ayah: "Ayah", ibu: "Ibu", wali: "Wali" }[row.guardian_relationship] || "Wali";
      guardianSec.appendChild(node("h4", "Data Orang Tua / Wali (Usia < 18 Tahun)"));
      guardianSec.appendChild(node("p", guardianRelation + ": " + (row.guardian_name || "-") + " · WA: " + (row.guardian_whatsapp || "-") + (row.guardian_email ? " · Email: " + row.guardian_email : "") + (row.guardian_consent ? " · Persetujuan tercatat ✓" : " · Persetujuan BELUM tercatat"), "application-guardian"));
      body.appendChild(guardianSec);
    }

    // Proof & WA verification section
    var proofSec = node("div", null, "rekap-detail-section");
    proofSec.appendChild(node("h4", "Verifikasi Bukti Follow & Komentar (MinDDPE / Screenshot Lama)"));
    var waRow = node("div", null, "rekap-inline-actions");
    var waHint = node("span", "", "rekap-save-hint");
    var waSelect = makeWaProofSelect(row, waHint);
    waRow.append(waSelect, waHint);

    var waPhone = normalizeWaPhone(row.whatsapp);
    var msg = "Halo " + row.full_name + ", kami MinDDPE menghubungi Anda terkait pendaftaran Duta DDPE Batch 1 (ID: " + row.reference_code + ").";
    if (waPhone) {
      var waBtn = node("a", "💬 Chat WA Pendaftar ↗", "rekap-wa-link");
      waBtn.href = "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msg);
      waBtn.target = "_blank";
      waBtn.rel = "noopener noreferrer";
      waRow.appendChild(waBtn);

      var twibbonWaUrl = buildApplicantTwibbonWaUrl(row);
      if (twibbonWaUrl) {
        var twWaBtn = node("a", "🖼️ Kirim Link Twibbon via WA ↗", "rekap-tw-wa-link");
        twWaBtn.href = twibbonWaUrl;
        twWaBtn.target = "_blank";
        twWaBtn.rel = "noopener noreferrer";
        waRow.appendChild(twWaBtn);
      }
    }
    var mailBtn = node("a", "Kirim Email ↗", "site-button site-button-outline rekap-mini-btn");
    mailBtn.href = "mailto:" + encodeURIComponent(row.email) + "?subject=" + encodeURIComponent("Pendaftaran DDPE Batch 1 (" + row.reference_code + ")") + "&body=" + encodeURIComponent(msg);
    waRow.appendChild(mailBtn);
    proofSec.appendChild(waRow);

    if (info.hasLegacyProof) {
      var proofBadge = node("span", "Ada Screenshot Web (Unggahan Lama)", "rekap-pill rekap-pill-web");
      var proofBtn = node("button", "Muat Pratinjau Screenshot", "site-button site-button-outline rekap-mini-btn");
      proofBtn.type = "button";
      var proofFeedback = node("span", "", "site-form-feedback");
      var proofImg = document.createElement("img");
      proofImg.className = "rekap-proof-img";
      proofImg.alt = "Screenshot bukti follow & komentar " + row.full_name;
      proofImg.hidden = true;
      var openProofTab = node("a", "Buka Gambar Ukuran Penuh ↗", "site-text-link");
      openProofTab.target = "_blank";
      openProofTab.rel = "noopener noreferrer";
      openProofTab.hidden = true;
      var loadedUrl = "";
      var loadProof = async function () {
        if (loadedUrl) {
          proofImg.hidden = !proofImg.hidden;
          proofBtn.textContent = proofImg.hidden ? "Tampilkan Screenshot" : "Sembunyikan Screenshot";
          return;
        }
        proofBtn.disabled = true;
        proofFeedback.textContent = "Memuat screenshot dari arsip…";
        try {
          var res = await fetch("/api/admin?view=application_proof&reference=" + encodeURIComponent(row.reference_code), {
            headers: { Authorization: "Bearer " + sessionToken() },
            cache: "no-store"
          });
          if (!res.ok) throw new Error(res.status === 404 ? "File screenshot tidak ditemukan di penyimpanan." : "Gagal memuat screenshot.");
          var blob = await res.blob();
          loadedUrl = URL.createObjectURL(blob);
          proofImg.src = loadedUrl;
          proofImg.hidden = false;
          openProofTab.href = loadedUrl;
          openProofTab.hidden = false;
          proofBtn.textContent = "Sembunyikan Screenshot";
          proofFeedback.textContent = "";
        } catch (err) {
          proofFeedback.textContent = err.message;
        } finally {
          proofBtn.disabled = false;
        }
      };
      proofBtn.addEventListener("click", loadProof);
      var legacyRow = node("div", null, "rekap-inline-actions");
      legacyRow.append(proofBadge, proofBtn, openProofTab, proofFeedback);
      proofSec.append(legacyRow, proofImg);
      if (autoLoadProof) loadProof();
    }
    body.appendChild(proofSec);

    // Selection review section
    var reviewSec = node("div", null, "rekap-detail-section");
    reviewSec.appendChild(node("h4", "Keputusan Seleksi & Catatan Internal"));
    var note = document.createElement("textarea");
    note.rows = 3;
    note.maxLength = 2000;
    note.placeholder = "Catatan internal panitia (opsional)";
    note.value = row.internal_note || "";
    reviewSec.appendChild(note);
    var reviewFeedback = node("p", "", "site-form-feedback");
    var actions = node("div", null, "site-admin-actions");
    ["reviewing", "accepted", "rejected"].forEach(function (status) {
      if (["accepted", "rejected"].includes(row.status)) return;
      if (status === "reviewing" && row.status === "under_review") return;
      var btn = node("button", { reviewing: "Tandai ditinjau", accepted: "Terima", rejected: "Tolak" }[status], status === "accepted" ? "site-button site-button-primary" : "site-button site-button-outline");
      btn.type = "button";
      btn.addEventListener("click", async function () {
        btn.disabled = true;
        try {
          await adminRequest("/api/admin", { method: "PATCH", body: { action: "review_application", id: row.id, status: status, note: note.value } });
          dialog.close();
          await refreshView("applications");
        } catch (error) {
          setMessage(reviewFeedback, error.message, "error");
          btn.disabled = false;
        }
      });
      actions.appendChild(btn);
    });
    if (["accepted", "rejected"].includes(row.status)) {
      actions.appendChild(node("span", "Keputusan akhir sudah tercatat (" + (APPLICATION_STATUS[row.status] || row.status) + ").", "site-form-feedback"));
    }
    reviewSec.append(actions, reviewFeedback);
    body.appendChild(reviewSec);

    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "open");
  }

  function renderApplications(rows) {
    var list = document.getElementById("application-list");
    applicationRows = Array.isArray(rows) ? rows : [];
    renderApplicationsSummary(applicationRows);

    if (applicationsLoadError) {
      list.replaceChildren();
      return;
    }

    var filterDefinitions = [
      { id: "application-pillar-filter", key: "pillar_id", label: "Pilar" },
      { id: "application-program-filter", key: "program_id", label: "Program" },
      { id: "application-recruitment-filter", key: "id", label: "Angkatan" }
    ];
    filterDefinitions.forEach(function (filter) {
      var select = document.getElementById(filter.id);
      if (!select) return;
      var selected = select.value;
      var values = new Map();
      applicationRows.forEach(function (row) {
        var recruitment = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
        var key = filter.key === "id" ? row.recruitment_id : recruitment && recruitment[filter.key];
        if (key) values.set(key, filter.key === "id" ? (recruitment && recruitment.title) || key : String(key).toUpperCase());
      });
      select.replaceChildren(new Option("Semua " + filter.label.toLowerCase(), "semua"));
      values.forEach(function (label, value) { select.add(new Option(label, value)); });
      if (Array.from(select.options).some(function (option) { return option.value === selected; })) select.value = selected;
    });

    var searchTerm = document.getElementById("application-search").value.trim().toLowerCase();
    var statusFilter = document.getElementById("application-status-filter").value;
    var waFilterEl = document.getElementById("application-wa-proof-filter");
    var waFilter = waFilterEl ? waFilterEl.value : "semua";
    var pillarFilter = document.getElementById("application-pillar-filter").value;
    var programFilter = document.getElementById("application-program-filter").value;
    var recruitmentFilter = document.getElementById("application-recruitment-filter").value;

    var visibleRows = applicationRows.filter(function (row) {
      var recruitment = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
      var info = resolveApplicationRow(row);
      var haystack = [
        row.full_name, row.email, row.reference_code, row.whatsapp, row.regency, row.province,
        info.school, info.instagram, info.igTagged, row.interests, row.experience
      ].join(" ").toLowerCase();
      return (!searchTerm || haystack.includes(searchTerm)) &&
        (statusFilter === "semua" || row.status === statusFilter) &&
        (waFilter === "semua" || info.waStatus === waFilter) &&
        (pillarFilter === "semua" || (recruitment && recruitment.pillar_id === pillarFilter)) &&
        (programFilter === "semua" || (recruitment && recruitment.program_id === programFilter)) &&
        (recruitmentFilter === "semua" || row.recruitment_id === recruitmentFilter);
    });

    list.replaceChildren();
    if (!visibleRows.length) {
      list.appendChild(node("p", applicationRows.length ? "Tidak ada pendaftar yang cocok dengan filter ini." : "Belum ada pendaftar pada cakupan izin Anda.", "rekap-empty"));
      return;
    }

    var table = document.createElement("table");
    table.className = "rekap-table";
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    ["ID & Waktu", "Pendaftar & Program", "Kontak & Instagram", "Bukti Follow & Komen", "Seleksi", "Detail"].forEach(function (label) {
      headRow.appendChild(node("th", label));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    visibleRows.forEach(function (row) {
      var rec = Array.isArray(row.recruitment) ? row.recruitment[0] : row.recruitment;
      var info = resolveApplicationRow(row);
      var tr = document.createElement("tr");

      // Col 1: ID & Timestamp
      var tdId = document.createElement("td");
      tdId.appendChild(node("span", row.reference_code, "rekap-ref"));
      tdId.appendChild(node("span", row.created_at ? formatWit(row.created_at) : "-", "rekap-sub"));
      tr.appendChild(tdId);

      // Col 2: Name, Pillar, School, Domisili
      var tdWho = document.createElement("td");
      tdWho.appendChild(node("strong", row.full_name));
      var badges = node("div");
      var pillarCode = rec && rec.pillar_id ? String(rec.pillar_id).toLowerCase() : "";
      if (pillarCode) {
        badges.appendChild(node("span", pillarCode.toUpperCase(), "rekap-pill rekap-pill-" + (pillarCode === "didpe" ? "didpe" : "dldpe")));
      }
      badges.appendChild(node("span", row.age + " thn", "rekap-pill rekap-pill-status"));
      if (row.is_minor) badges.appendChild(node("span", "Izin Ortu <18", "rekap-pill rekap-pill-minor"));
      tdWho.appendChild(badges);
      if (info.school) tdWho.appendChild(node("span", info.school, "rekap-sub"));
      tdWho.appendChild(node("span", (row.regency || "-") + ", " + (row.province || "-"), "rekap-sub"));
      tr.appendChild(tdWho);

      // Col 3: Contact & IG
      var tdContact = document.createElement("td");
      tdContact.appendChild(node("span", row.whatsapp || "-"));
      tdContact.appendChild(node("span", row.email || "-", "rekap-sub"));
      if (info.instagram) {
        var igWrap = node("span", "", "rekap-sub");
        var handle = info.instagram.replace(/^@+/, "");
        var igA = node("a", "@" + handle);
        igA.href = "https://instagram.com/" + encodeURIComponent(handle);
        igA.target = "_blank";
        igA.rel = "noopener noreferrer";
        igWrap.append("IG: ", igA);
        tdContact.appendChild(igWrap);
      }
      if (info.igTagged) {
        tdContact.appendChild(node("span", "Tag: " + info.igTagged, "rekap-sub"));
      }
      tr.appendChild(tdContact);

      // Col 4: Proof & WA status dropdown + Chat WA
      var tdProof = document.createElement("td");
      var proofBox = node("div", null, "rekap-proof-cell");
      if (info.hasLegacyProof) {
        var webRow = node("div", null, "rekap-inline-actions");
        webRow.appendChild(node("span", "Ada Screenshot Web", "rekap-pill rekap-pill-web"));
        var viewProofBtn = node("button", "Lihat", "site-button site-button-outline rekap-mini-btn");
        viewProofBtn.type = "button";
        viewProofBtn.addEventListener("click", function () { openApplicationDetail(row, true); });
        webRow.appendChild(viewProofBtn);
        proofBox.appendChild(webRow);
      }
      var hintEl = node("span", "", "rekap-save-hint");
      var waSelect = makeWaProofSelect(row, hintEl);
      proofBox.appendChild(waSelect);

      var waActions = node("div", null, "rekap-inline-actions");
      var waPhone = normalizeWaPhone(row.whatsapp);
      if (waPhone) {
        var waMsg = "Halo " + row.full_name + ", kami MinDDPE menghubungi Anda terkait pendaftaran Duta DDPE Batch 1 (ID: " + row.reference_code + ").";
        var chatWa = node("a", "Chat WA ↗", "rekap-wa-link");
        chatWa.href = "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(waMsg);
        chatWa.target = "_blank";
        chatWa.rel = "noopener noreferrer";
        waActions.appendChild(chatWa);

        var rowTwibbonWaUrl = buildApplicantTwibbonWaUrl(row);
        if (rowTwibbonWaUrl) {
          var rowTwWa = node("a", "Kirim Link Twibbon via WA ↗", "rekap-tw-wa-link");
          rowTwWa.href = rowTwibbonWaUrl;
          rowTwWa.target = "_blank";
          rowTwWa.rel = "noopener noreferrer";
          waActions.appendChild(rowTwWa);
        }
      }
      waActions.appendChild(hintEl);
      proofBox.appendChild(waActions);
      tdProof.appendChild(proofBox);
      tr.appendChild(tdProof);

      // Col 5: Selection status
      var tdStatus = document.createElement("td");
      tdStatus.appendChild(node("span", APPLICATION_STATUS[row.status] || row.status, "rekap-pill rekap-pill-status"));
      if (row.internal_note) tdStatus.appendChild(node("span", row.internal_note, "rekap-sub"));
      tr.appendChild(tdStatus);

      // Col 6: Detail button
      var tdDetail = document.createElement("td");
      var detailBtn = node("button", "Lihat Detail", "site-button site-button-outline rekap-mini-btn");
      detailBtn.type = "button";
      detailBtn.addEventListener("click", function () { openApplicationDetail(row, false); });
      tdDetail.appendChild(detailBtn);
      tr.appendChild(tdDetail);

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    list.appendChild(table);
  }

  function renderPartnerships(rows) {
    var list = document.getElementById("partnership-list");
    list.replaceChildren();
    (rows || []).forEach(function (row) {
      var item = node("article", null, "site-admin-item site-application-item");
      var details = node("div", null, "site-admin-item-main");
      details.appendChild(node("strong", row.organization_name + " · " + row.reference_code));
      details.appendChild(node("p", row.contact_name + " · " + row.email + " · " + row.whatsapp));
      details.appendChild(node("p", row.collaboration_type + " · " + (PARTNERSHIP_STATUS[row.status] || row.status)));
      details.appendChild(node("p", row.message));
      var note = document.createElement("textarea");
      note.rows = 2;
      note.maxLength = 2000;
      note.placeholder = "Catatan internal (opsional)";
      note.value = row.internal_note || "";
      details.appendChild(note);
      var actions = node("div", null, "site-admin-actions");
      ["reviewing", "closed"].forEach(function (status) {
        if (row.status === "closed" || row.status === "archived") return;
        if (status === "reviewing" && row.status === "under_review") return;
        var button = node("button", status === "reviewing" ? "Tandai ditinjau" : "Tutup", status === "closed" ? "site-button site-button-outline" : "site-button site-button-primary");
        button.type = "button";
        button.addEventListener("click", async function () {
          try {
            await adminRequest("/api/admin", { method: "PATCH", body: { action: "review_partnership", id: row.id, status, note: note.value } });
            await refreshView("partnerships");
          } catch (error) { setMessage(alert, error.message, "error"); }
        });
        actions.appendChild(button);
      });
      item.append(details, actions);
      list.appendChild(item);
    });
    if (!list.childElementCount) list.appendChild(node("p", "Tidak ada minat kemitraan pada layanan ini."));
  }

  async function refreshView(view) {
    try {
      setMessage(alert, "Memuat data…");
      if (view === "leadership") renderLeadership(await adminRequest("/api/admin?view=leadership"));
      if (view === "events") renderEvents((await adminRequest("/api/admin?view=events")).events);
      if (view === "comments") renderComments((await adminRequest("/api/admin?view=comments")).comments);
      if (view === "articles") renderArticles(await adminRequest("/api/admin?view=articles"));
      if (view === "site_content") await window.DDPEContent.render(await adminRequest("/api/admin?view=site_content"));
      if (view === "recruitments") renderRecruitments((await adminRequest("/api/admin?view=recruitments")).recruitments);
      if (view === "applications") {
        applicationsLoadError = "";
        setApplicationsBanner("Memuat data pendaftar langsung dari database DDPE…", "", false);
        try {
          var appResult = await adminRequest("/api/admin?view=applications");
          setApplicationsBanner("", "", false);
          renderApplications(appResult.applications || []);
        } catch (appErr) {
          applicationsLoadError = appErr.message || "Gagal memuat data pendaftar dari server.";
          setApplicationsBanner("Gagal memuat data pendaftar dari database: " + applicationsLoadError + " (Data tidak ditampilkan sebagai 0).", "error", true);
          renderApplications([]);
          throw appErr;
        }
      }
      if (view === "partnerships" && window.DDPEPartners) await window.DDPEPartners.render(has("partnership_reviewer") ? (await adminRequest("/api/admin?view=partnerships")).inquiries : null, renderPartnerships);
      else if (view === "partnerships") renderPartnerships((await adminRequest("/api/admin?view=partnerships")).inquiries);
      if (view === "permissions") await renderPermissionsView();
      setMessage(alert, "Data dimuat dari server.", "success");
    } catch (error) { setMessage(alert, error.message, "error"); }
  }

  function showDashboard(grants) {
    permissionRows = grants || [];
    login.hidden = true;
    app.hidden = false;
    document.getElementById("account-email").textContent = session.user && session.user.email ? session.user.email : "Akun terverifikasi";
    document.querySelectorAll("[data-permission]").forEach(function (element) {
      var required = element.dataset.permission.split(",");
      element.hidden = !required.some(has);
    });
    document.querySelectorAll("[data-view]").forEach(function (button) {
      if (!button.hidden && !currentView) activateView(button.dataset.view);
    });
    document.getElementById("publish-now").hidden=!(has("publisher") && has("content_editor"));
    if (has("application_exporter")) document.getElementById("export-applications").hidden = false;
  }

  async function establishSession(nextSession) {
    session = nextSession;
    if (!session) {
      currentView="";
      document.querySelectorAll("[data-panel]").forEach(p=>p.hidden=true);
      document.querySelectorAll(".site-admin-list").forEach(p=>p.replaceChildren());
      articleForm.reset();editor.replaceChildren();if(window.DDPEContent)window.DDPEContent.reset();
      app.hidden = true;
      login.hidden = false;
      permissionRows = [];
      return;
    }
    try {
      var result = await adminRequest("/api/admin?view=me");
      if (!result.permissions || result.permissions.length === 0) {
        app.hidden = true;
        login.hidden = false;
        await client.auth.signOut();
        setMessage(loginFeedback, "Akun terdaftar, tetapi belum diberi izin pengurus. Hubungi pengelola akses.", "error");
        return;
      }
      showDashboard(result.permissions);
      setMessage(alert, "Akses diverifikasi untuk akun ini.", "success");
    } catch (error) {
      app.hidden = true;
      login.hidden = false;
      setMessage(loginFeedback, error.message, "error");
    }
  }

  async function resizeImage(file, maxSide) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) throw new Error("Pilih JPG, PNG, atau WebP hingga 12 MB.");
    var image = await createImageBitmap(file);
    var scale = Math.min(1, (maxSide || 1800) / image.width, (maxSide || 1800) / image.height);
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/webp", 0.82); });
    if (!blob || blob.size > 3 * 1024 * 1024) throw new Error("Ukuran hasil kompresi melebihi 3 MB.");
    return blob;
  }

  var MEDIA_ERRORS = {
    alt_text_required: "Keterangan gambar wajib diisi (minimal 4 karakter).",
    payload_too_large: "Ukuran gambar terlalu besar. Pilih gambar yang lebih kecil.",
    forbidden: "Akun Anda tidak memiliki izin mengunggah gambar.",
    image_too_large: "Logo terlalu besar. Gunakan gambar maksimal 2 MB.",
    unsupported_media_type: "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP."
  };

  // Kompres, lalu unggah ke /api/media dengan laporan progres. Mengembalikan { id, url, alt }.
  async function postMedia(file, alt, onStage, purpose) {
    onStage({ stage: "compress" });
    var blob = await resizeImage(file, purpose === "partner_logo" ? 800 : 1800);
    var bytes = new Uint8Array(await blob.arrayBuffer());
    var binary = "";
    for (var offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000));
    return new Promise(function (resolve, reject) {
      var request = new XMLHttpRequest();
      request.open("POST", "/api/media");
      request.setRequestHeader("Authorization", "Bearer " + sessionToken());
      request.setRequestHeader("Content-Type", "application/json");
      request.upload.addEventListener("progress", function (event) {
        if (event.lengthComputable) onStage({ stage: "upload", percent: Math.round(event.loaded / event.total * 100) });
      });
      request.addEventListener("load", function () {
        var payload = {};
        try { payload = JSON.parse(request.responseText); } catch (_error) {}
        if (request.status >= 200 && request.status < 300) resolve(payload);
        else reject(new Error(MEDIA_ERRORS[payload.error] || "Unggah gagal. Tidak ada referensi gambar yang disimpan."));
      });
      request.addEventListener("error", function () { reject(new Error("Jaringan gagal. Gambar belum tersimpan.")); });
      request.addEventListener("abort", function () { reject(new Error("Unggah dibatalkan. Gambar belum tersimpan.")); });
      request.send(JSON.stringify({ data: btoa(binary), alt: String(alt || "").trim(), purpose: purpose || undefined }));
    });
  }

  function progressReporter(statusEl, progressEl) {
    return function (info) {
      if (info.stage === "compress") {
        progressEl.hidden = false; progressEl.removeAttribute("value");
        statusEl.textContent = "Mengompres gambar…";
      } else {
        progressEl.hidden = false; progressEl.value = info.percent;
        statusEl.textContent = "Mengunggah gambar… " + info.percent + "%";
      }
      statusEl.dataset.state = "";
    };
  }

  async function uploadCover(file, alt) {
    var status = document.getElementById("article-image-status");
    var progress = document.getElementById("article-upload-progress");
    try {
      var result = await postMedia(file, alt, progressReporter(status, progress));
    } catch (error) {
      status.textContent = error.message;
      status.dataset.state = "error";
      throw error;
    } finally { progress.hidden = true; }
    articleForm.elements.cover_url.value = result.url;
    articleForm.elements.cover_media_id.value = result.id;
    articleForm.elements.cover_alt.value = result.alt;
    status.textContent = "Foto sampul tersimpan.";
    status.dataset.state = "success";
    selectedImage = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    showCoverPreview(result.url);
    document.getElementById("article-image").value = "";
  }

  function setSelectedImage(file) {
    var status = document.getElementById("article-image-status");
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
      selectedImage = null;
      status.textContent = "Pilih JPG, PNG, atau WebP hingga 12 MB. Gambar belum diunggah.";
      status.dataset.state = "error";
      return;
    }
    selectedImage = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    var preview = document.getElementById("article-image-preview");
    preview.src = previewUrl;
    preview.hidden = false;
    status.textContent = file.name + " · " + (file.size / 1024 / 1024).toFixed(1) + " MB. Isi keterangan foto, lalu simpan; foto diunggah saat Anda menyimpan.";
    status.dataset.state = "";
  }

  document.querySelectorAll("[data-view]").forEach(function (button) {
    button.addEventListener("click", function () { activateView(button.dataset.view); });
  });
  document.querySelectorAll("[data-refresh]").forEach(function (button) {
    button.addEventListener("click", function () { refreshView(button.dataset.refresh); });
  });
  ["application-search", "application-status-filter", "application-wa-proof-filter", "application-pillar-filter", "application-program-filter", "application-recruitment-filter"].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", function () { renderApplications(applicationRows); });
    el.addEventListener("change", function () { renderApplications(applicationRows); });
  });

  function copyQuickLink(url) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(url).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }
  function copyQuickLinkFallback(url) {
    try {
      var ta = document.createElement("textarea");
      ta.value = url;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_err) {
      return false;
    }
  }
  var twibbonFeedbackTimer = null;
  document.querySelectorAll("[data-copy-twibbon]").forEach(function (button) {
    button.addEventListener("click", async function () {
      var pilar = (button.getAttribute("data-copy-twibbon") || "").trim().toLowerCase();
      var url = buildTwibbonShareUrl(pilar, "");
      var feedbackEl = document.getElementById("copy-twibbon-feedback");
      var copied = await copyQuickLink(url);
      if (!copied) copied = copyQuickLinkFallback(url);
      var label = pilar === "dldpe" ? "Link DLDPE" : pilar === "didpe" ? "Link DIDPE" : "Link Twibbon";
      if (feedbackEl) {
        feedbackEl.textContent = copied ? (label + " tersalin: " + url) : ("Salin manual: " + url);
        clearTimeout(twibbonFeedbackTimer);
        twibbonFeedbackTimer = setTimeout(function () { feedbackEl.textContent = ""; }, 4500);
      }
    });
  });

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;
    if (!client) return setMessage(loginFeedback, "Konfigurasi Supabase belum tersedia.", "error");
    var data = new FormData(loginForm);
    setMessage(loginFeedback, "Memverifikasi akun…");
    var result = await client.auth.signInWithPassword({ email: data.get("email"), password: data.get("password") });
    if (result.error) return setMessage(loginFeedback, "Email atau kata sandi tidak cocok.", "error");
    await establishSession(result.data.session);
  });

  document.getElementById("sign-out").addEventListener("click", async function () {
    await client.auth.signOut();
    await establishSession(null);
  });

  // Validasi dengan pesan yang mudah dipahami; membuka Pengaturan Lanjutan bila kolom bermasalah ada di dalamnya.
  function validateArticle(needsCoverAlt) {
    var fb = document.getElementById("article-feedback");
    var fail = function (message, field, advanced) {
      if (advanced) document.getElementById("article-advanced").open = true;
      setMessage(fb, message, "error");
      if (field) field.focus();
      return false;
    };
    var title = articleForm.elements.title.value.trim();
    if (title.length < 4) return fail("Judul minimal 4 karakter.", articleForm.elements.title);
    if (editor.textContent.trim().length < 20) return fail("Isi artikel minimal 20 karakter.", editor);
    if (needsCoverAlt && articleForm.elements.cover_alt.value.trim().length < 4) return fail("Isi keterangan foto sampul (minimal 4 karakter) agar foto dapat diunggah.", articleForm.elements.cover_alt);
    var slug = articleForm.elements.slug;
    if (!slug.value) slug.value = slugify(title);
    if (!slug.checkValidity()) return fail("Alamat artikel (slug) hanya boleh huruf kecil, angka, dan tanda hubung.", slug, true);
    if (!articleForm.elements.category.value.trim()) return fail("Kategori wajib diisi.", articleForm.elements.category, true);
    return true;
  }

  var articleBusy = false;
  function setArticleBusy(busy, activeId) {
    articleBusy = busy;
    ["save-article", "submit-article", "publish-now"].forEach(function (id) {
      var button = document.getElementById(id);
      if (busy) { button.disabled = true; if (id === activeId) { button.dataset.label = button.textContent; button.textContent = "Memproses…"; } }
      else { if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; } button.disabled = false; }
    });
    if (!busy) syncArticleButtons();
  }

  articleForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (articleBusy) return;
    articleForm.elements.body.value=DDPEEditorial.clean(editor.innerHTML);
    var action = event.submitter && event.submitter.id;
    var publishNow = action === "publish-now";
    var submitAfter = action === "submit-article";
    var image = selectedImage;
    var feedback = document.getElementById("article-feedback");
    if (!validateArticle(Boolean(image))) return;
    if (publishNow && !window.confirm("Terbitkan artikel ini ke situs publik sekarang?")) return;
    if (submitAfter && !window.confirm("Ajukan artikel ini kepada penerbit untuk ditinjau?")) return;
    setArticleBusy(true, action || "save-article");
    var data = new FormData(articleForm);
    var body = Object.fromEntries(data.entries());
    try {
      if (image) {
        setMessage(feedback, "Mengunggah foto sampul…");
        await uploadCover(image, articleForm.elements.cover_alt.value);
        body.cover_url = articleForm.elements.cover_url.value;
        body.cover_media_id = articleForm.elements.cover_media_id.value;
        body.cover_alt = articleForm.elements.cover_alt.value;
      }
      setMessage(feedback, "Menyimpan artikel…");
      body.action = "save_article";
      if (articleForm.elements.revision_id.value) {
        body.id = articleForm.elements.id.value;
        body.revision_id = articleForm.elements.revision_id.value;
      }
      var saved = await adminRequest("/api/admin", { method: "POST", body });
      articleForm.elements.slug.dataset.manual="true";
      var status = "draft";
      if (saved.article) {
        articleForm.elements.id.value = saved.article.id;
        articleForm.elements.revision_id.value = "";
        articleForm.dataset.revisionArticle = "";
        status = saved.article.status || "draft";
      }
      if (saved.revision) {
        articleForm.elements.revision_id.value = saved.revision.id;
        articleForm.dataset.revisionArticle = saved.revision.article_id;
        status = saved.revision.status || "draft";
      }
      var id = articleForm.elements.id.value, revisionId = articleForm.elements.revision_id.value || undefined;
      if (publishNow) {
        setMessage(feedback, "Menerbitkan artikel…");
        await adminRequest("/api/admin", { method: "POST", body: { action: "submit_article", id, revision_id: revisionId } });
        await adminRequest("/api/admin", { method: "POST", body: { action: "publish_article", id, revision_id: revisionId } });
        articleForm.elements.revision_id.value = "";
        status = "published";
      } else if (submitAfter) {
        setMessage(feedback, "Mengajukan untuk ditinjau…");
        await adminRequest("/api/admin", { method: "POST", body: revisionId ? { action: "submit_article", revision_id: revisionId } : { action: "submit_article", id } });
        status = "submitted";
      }
      setArticleState((publishNow ? "Terbit" : submitAfter ? "Menunggu review" : "Draf tersimpan") + ": " + body.title.trim(), status);
      setMessage(feedback, publishNow ? "Artikel diterbitkan dan tampil di situs publik."
        : submitAfter ? "Artikel diajukan kepada penerbit. Versi publik belum berubah."
        : "Draf tersimpan. Belum diterbitkan.", "success");
      await reloadArticles();
    } catch (error) {
      setMessage(feedback, error.message, "error");
    } finally {
      setArticleBusy(false);
    }
  });

  document.getElementById("article-image").addEventListener("change", function () {
    setSelectedImage(this.files[0]);
  });

  var dropzone = document.getElementById("article-dropzone");
  ["dragenter", "dragover"].forEach(function (eventName) {
    dropzone.addEventListener(eventName, function (event) {
      event.preventDefault();
      dropzone.classList.add("is-dragging");
    });
  });
  ["dragleave", "drop"].forEach(function (eventName) {
    dropzone.addEventListener(eventName, function (event) {
      event.preventDefault();
      dropzone.classList.remove("is-dragging");
    });
  });
  dropzone.addEventListener("drop", function (event) {
    setSelectedImage(event.dataTransfer && event.dataTransfer.files[0]);
  });

  recruitmentTrack.addEventListener("change", function () { applyTrack(true); });
  recruitmentForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    var saveButton = document.getElementById("save-recruitment");
    if (!recruitmentForm.reportValidity()) return;
    var data = new FormData(recruitmentForm);
    var body = Object.fromEntries(data.entries());
    var opens = body.opens_at ? Date.parse(body.opens_at + ":00+09:00") : null;
    var closes = body.closes_at ? Date.parse(body.closes_at + ":00+09:00") : null;
    if (opens !== null && Number.isNaN(opens) || closes !== null && Number.isNaN(closes)) return setMessage(recruitmentFeedback, "Format tanggal tidak valid.", "error");
    if (opens !== null && closes !== null && closes <= opens) return setMessage(recruitmentFeedback, "Waktu tutup harus setelah waktu mulai.", "error");
    if (!body.minimum_age) body.minimum_age = trackMinAge();
    if (Number(body.minimum_age) < trackMinAge()) return setMessage(recruitmentFeedback, "Usia minimum untuk program ini tidak boleh di bawah " + trackMinAge() + " tahun.", "error");
    body.action = "save_recruitment";
    body.guardian_review_required = true;
    body.opens_at = opens === null ? null : new Date(opens).toISOString();
    body.closes_at = closes === null ? null : new Date(closes).toISOString();
    saveButton.disabled = true;
    var idle = saveButton.textContent;
    saveButton.textContent = "Menyimpan…";
    try {
      var result = await adminRequest("/api/admin", { method: "POST", body });
      var saved = result && result.recruitment;
      setMessage(recruitmentFeedback, "Periode tersimpan" + (saved ? " (status: " + recruitmentStatus(saved).label + ")" : "") + ". Gunakan Buka atau Tutup pada daftar untuk mengubah status.", "success");
      if (saved) { recruitmentForm.elements.id.value = saved.id; recruitmentState.textContent = describeRecruitment(saved); }
      await refreshView("recruitments");
    } catch (error) { setMessage(recruitmentFeedback, error.message, "error"); }
    finally { saveButton.disabled = false; saveButton.textContent = idle; }
  });

  document.getElementById("new-recruitment").addEventListener("click", resetRecruitmentForm);
  applyTrack(false);

  permissionForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!permissionForm.reportValidity()) return;
    var data = new FormData(permissionForm);
    var body = Object.fromEntries(data.entries());
    body.action = "grant_permission";
    if (body.scope_type === "organization") body.scope_id = null;
    try {
      await adminRequest("/api/admin", { method: "POST", body });
      setMessage(document.getElementById("permission-feedback"), "Izin disimpan dan dicatat.", "success");
      permissionForm.reset();
      await refreshView("permissions");
    } catch (error) { setMessage(document.getElementById("permission-feedback"), error.message, "error"); }
  });

  document.getElementById("export-applications").addEventListener("click", async function () {
    var exportBtn = this;
    var originalLabel = exportBtn.textContent;
    exportBtn.disabled = true;
    exportBtn.textContent = "Menyiapkan CSV…";
    try {
      var response = await fetch("/api/admin?view=applications&format=csv", { headers: { Authorization: "Bearer " + sessionToken() }, cache: "no-store" });
      if (!response.ok) throw new Error("Ekspor ditolak atau gagal. Pastikan izin ekspor masih aktif.");
      var blob = await response.blob();
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "ddpe-rekap-pendaftar.csv";
      link.click();
      URL.revokeObjectURL(url);
      setMessage(alert, "Rekap lengkap CSV (UTF-8) berhasil diunduh langsung dari database.", "success");
    } catch (error) { setMessage(alert, error.message, "error"); }
    finally { exportBtn.disabled = false; exportBtn.textContent = originalLabel; }
  });

  document.querySelector('[name="scope_type"]').addEventListener("change", function () {
    var field = permissionForm.elements.scope_id;
    field.required = this.value !== "organization";
    field.disabled = this.value === "organization";
    if (field.disabled) field.value = "";
  });

  async function initializeAuth() {
    if (!window.supabase || !window.supabase.createClient) {
      document.getElementById("dashboard-config-state").textContent = "SDK autentikasi belum tersedia. Periksa koneksi dan coba lagi.";
      loginForm.querySelector("button[type=submit]").disabled = true;
      return;
    }
    try {
      var response = await fetch("/api/public-config", { cache: "no-store" });
      if (!response.ok) throw new Error("public_config_not_available");
      cfg = await response.json();
    } catch (_error) {
      document.getElementById("dashboard-config-state").textContent = "Supabase Auth belum dikonfigurasi untuk Preview ini. Login dinonaktifkan.";
      loginForm.querySelector("button[type=submit]").disabled = true;
      return;
    }
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      document.getElementById("dashboard-config-state").textContent = "Supabase Auth belum dikonfigurasi untuk Preview ini. Login dinonaktifkan.";
      loginForm.querySelector("button[type=submit]").disabled = true;
      return;
    }

    document.getElementById("dashboard-config-state").hidden = true;
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    client.auth.onAuthStateChange(function (event, nextSession) {
      if (event !== "INITIAL_SESSION" && event !== "TOKEN_REFRESHED" && event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      establishSession(nextSession);
    });
    client.auth.getSession().then(function (result) { establishSession(result.data.session); });
  }

  const editorial=window.DDPEEditorial;
  function slugify(s){return s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100).replace(/-$/,'');}
  articleForm.elements.title.addEventListener('input',()=>{if(articleForm.elements.slug.dataset.manual!=='true')articleForm.elements.slug.value=slugify(articleForm.elements.title.value);});
  articleForm.elements.slug.addEventListener('input',()=>articleForm.elements.slug.dataset.manual=articleForm.elements.slug.value?'true':'false');
  articleForm.elements.meta_description.addEventListener('input',()=>{document.getElementById('seo-counter').textContent=articleForm.elements.meta_description.value.length+' karakter · sasaran 120–160';});
  document.querySelectorAll('[data-format]').forEach(button=>{button.addEventListener('mousedown',e=>e.preventDefault());button.addEventListener('click',()=>{editor.focus();document.execCommand(button.dataset.format,false,button.dataset.value || null);});});
  document.getElementById('editor-link').onclick=()=>{const link=prompt('Alamat tautan HTTPS:');if(!link)return;const safe=editorial.url(link);if(!safe)return setMessage(document.getElementById('article-feedback'),'Alamat tautan tidak valid.','error');editor.focus();document.execCommand('createLink',false,safe);};
  editor.addEventListener('paste',event=>{event.preventDefault();const data=event.clipboardData;document.execCommand('insertHTML',false,editorial.clean(data.getData('text/html') || data.getData('text/plain')));});
  document.getElementById('new-article').onclick=()=>{articleForm.reset();articleForm.elements.id.value='';articleForm.elements.revision_id.value='';articleForm.elements.cover_media_id.value='';articleForm.elements.slug.dataset.manual='false';articleForm.dataset.revisionArticle='';editor.replaceChildren();selectedImage=null;document.getElementById('article-image').value='';showCoverPreview('');document.getElementById('seo-counter').textContent='0 karakter · sasaran 120–160';setArticleState('Artikel baru. Belum disimpan.','');setMessage(document.getElementById('article-feedback'),'');articleForm.elements.title.focus();};
  function openPreview(row){
    const a={...row};a.body=row.body===undefined?'':row.body;a.tags=Array.isArray(row.tags)?row.tags:String(row.tags||'').split(',').map(t=>t.trim()).filter(Boolean);a.id=a.id || 'preview';a.title=a.title||'Tanpa judul';
    const dialog=document.getElementById('article-preview');dialog.querySelector('iframe').srcdoc='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="'+location.origin+'/css/site.css"><link rel="stylesheet" href="'+location.origin+'/css/editorial.css"><body class="ddpe-reader"><p>Pratinjau — belum dipublikasikan. Tombol interaktif dinonaktifkan.</p><main class="site-container"><article>'+editorial.render(a)+'</article></main></body></html>';dialog.showModal();
  }
  document.getElementById('preview-article').onclick=()=>{
    const a=Object.fromEntries(new FormData(articleForm));a.body=editorial.clean(editor.innerHTML);openPreview(a);
  };
  async function uploadImage(file,alt,onStage,purpose){
    if(!file)throw Error('Pilih gambar terlebih dahulu.');if(!alt || alt.trim().length<4)throw Error('Isi keterangan gambar minimal 4 karakter.');
    return postMedia(file,alt,onStage || function(){},purpose);
  }
  let selection=null;
  editor.addEventListener('keyup',captureSelection);editor.addEventListener('mouseup',captureSelection);
  function captureSelection(){const s=window.getSelection();if(s.rangeCount && editor.contains(s.anchorNode))selection=s.getRangeAt(0).cloneRange();}
  const inlinePanel=document.getElementById('inline-image-panel'),inlineToggle=document.getElementById('toggle-inline-image');
  inlineToggle.addEventListener('mousedown',e=>e.preventDefault());
  inlineToggle.onclick=()=>{captureSelection();inlinePanel.hidden=!inlinePanel.hidden;inlineToggle.setAttribute('aria-expanded',String(!inlinePanel.hidden));if(!inlinePanel.hidden)document.getElementById('inline-image').focus();};
  document.getElementById('insert-image').onclick=async function(){
    const status=document.getElementById('inline-image-status'),progress=document.getElementById('inline-progress'),alt=document.getElementById('inline-alt').value;
    this.disabled=true;try{const result=await uploadImage(document.getElementById('inline-image').files[0],alt,progressReporter(status,progress));editor.focus();if(selection && editor.contains(selection.commonAncestorContainer)){const s=window.getSelection();s.removeAllRanges();s.addRange(selection);}else{const r=document.createRange();r.selectNodeContents(editor);r.collapse(false);const s=window.getSelection();s.removeAllRanges();s.addRange(r);}
    document.execCommand('insertHTML',false,'<figure><img src="'+editorial.esc(result.url)+'" alt="'+editorial.esc(alt)+'"><figcaption>'+editorial.esc(alt)+'</figcaption></figure><p><br></p>');status.textContent='Gambar disisipkan. Simpan artikel untuk menyimpan perubahan.';status.dataset.state='success';document.getElementById('inline-image').value='';document.getElementById('inline-alt').value='';inlinePanel.hidden=true;inlineToggle.setAttribute('aria-expanded','false');setMessage(document.getElementById('article-feedback'),'Gambar disisipkan. Simpan artikel untuk menyimpan perubahan.','success');}
    catch(err){status.textContent=err.message;status.dataset.state='error';}finally{progress.hidden=true;this.disabled=false;}
  };
  function button(label,fn){const b=node('button',label);b.type='button';b.onclick=fn;return b;}
  function field(parent,label,value,change,multiline){const wrap=node('label',label),input=node(multiline?'textarea':'input');input.value=value || '';input.maxLength=multiline?5000:1200;input.oninput=()=>change(input.value);wrap.append(input);parent.append(wrap);return input;}
  const eventForm=document.getElementById('event-form');
  function resetEvent(){eventForm.reset();eventForm.elements.id.value='';eventForm.elements.version.value='';}
  document.getElementById('new-event').onclick=resetEvent;
  function renderEvents(rows){const list=document.getElementById('event-list');list.replaceChildren();if(!rows.length)list.append(node('p','Belum ada kegiatan. Tambahkan melalui formulir.'));rows.forEach(row=>{const item=node('article',null,'site-admin-item');item.append(node('h3',row.title),node('p',row.date.slice(0,16).replace('T',' ')+' WIT · '+(row.status!=='upcoming'?'Terlaksana':row.date.slice(0,10)<new Date(Date.now()+9*3600000).toISOString().slice(0,10)?'Tanggal sudah lewat · di situs publik tampil sebagai Terlaksana':'Akan datang')));item.append(button('Edit',()=>{resetEvent();Object.keys(row).forEach(k=>{if(eventForm.elements[k] && k!=='upload')eventForm.elements[k].value=k==='date'?row[k].slice(0,16):row[k];});}),button('Hapus',async()=>{if(!confirm('Hapus kegiatan ini?'))return;try{await adminRequest('/api/admin',{method:'POST',body:{action:'delete_event',id:row.id,version:row.version}});await refreshView('events');}catch(err){setMessage(alert,err.message,'error');}}));list.append(item);});}
  eventForm.onsubmit=async ev=>{ev.preventDefault();if(!eventForm.reportValidity())return;const b=eventForm.querySelector('[type=submit]');b.disabled=true;try{const data=Object.fromEntries(new FormData(eventForm));if(data.upload && data.upload.size)data.image=(await uploadImage(data.upload,data.alt)).url;delete data.upload;const version=data.version || null;delete data.version;data.id=data.id || 'event-'+crypto.randomUUID();data.date=data.date+'+09:00';await adminRequest('/api/admin',{method:'POST',body:{action:'save_event',event:data,version}});resetEvent();await refreshView('events');setMessage(document.getElementById('event-feedback'),'Kegiatan tersimpan dan tampil di halaman publik.','success');}catch(err){setMessage(document.getElementById('event-feedback'),err.message,'error');}finally{b.disabled=false;}};
  function renderComments(rows){const host=document.getElementById('comment-list');host.replaceChildren();if(!rows.length)host.append(node('p','Belum ada komentar.'));rows.forEach(row=>{const item=node('article',null,'site-admin-item');item.append(node('strong',row.name+' · '+(COMMENT_STATUS[row.status]||row.status)),node('p',row.body));['approved','rejected'].filter(status=>status!==row.status).forEach(status=>item.append(button(status==='approved'?'Tampilkan':'Sembunyikan',async()=>{try{await adminRequest('/api/admin',{method:'POST',body:{action:'moderate_comment',id:row.id,status}});await refreshView('comments');}catch(err){setMessage(alert,err.message,'error');}})));host.append(item);});}

  let leadershipData={members:[]},leadershipVersion=null;
  const leadershipForm=document.getElementById('leadership-form'),leadershipFeedback=document.getElementById('leadership-feedback');
  const UNIT_LABELS={induk:'BPH DDPE (DP-BPH)',divisi:'3 Divisi Pendukung (DP-DIV)',dldpe:'DLDPE · Pilar 1 (DL)',didpe:'DIDPE · Pilar 2 (DI)',amex:'AMEX · Unit Relawan (AX)'};
  function newLeader(){leadershipForm.reset();leadershipForm.elements.id.value='';leadershipForm.elements.period_start.value=2026;leadershipForm.elements.period_end.value=2029;leadershipForm.elements.order.value=leadershipData.members.length+1;leadershipForm.elements.name.required=true;if(leadershipForm.elements.needs_ktp_name)leadershipForm.elements.needs_ktp_name.checked=false;document.getElementById('leadership-photo-preview').hidden=true;}
  function showLeadershipPhoto(value){const image=document.getElementById('leadership-photo-preview');const url=DDPEEditorial.url(value,true);image.hidden=!url;if(url)image.src=url;}
  async function persistLeadership(next){const result=await adminRequest('/api/admin',{method:'POST',body:{action:'save_leadership',leadership:next,version:leadershipVersion}});if(!result.saved)throw Error('Data belum tersimpan.');renderLeadership(await adminRequest('/api/admin?view=leadership'));}
  function renderLeadership(result){
    leadershipData=result.leadership || {members:[]};leadershipVersion=result.version || null;
    const list=document.getElementById('leadership-list');list.replaceChildren();
    ['induk','divisi','dldpe','didpe','amex'].forEach(unit=>{list.append(node('h3',UNIT_LABELS[unit]));const rows=leadershipData.members.filter(m=>m.unit===unit).sort((a,b)=>a.order-b.order);if(!rows.length)list.append(node('p','Belum ada posisi pada unit ini. Tambahkan melalui formulir.'));rows.forEach(m=>{
      const item=node('article',null,'site-admin-item');
      const title=node('strong',(m.code?'['+m.code+'] ':'')+(m.name || m.role));
      if(m.needs_ktp_name){const flag=node('span','Lengkapi nama KTP');flag.style.cssText='display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;vertical-align:middle';title.append(flag);}
      item.append(title,node('p',m.role+' · '+m.period_start+'–'+m.period_end+' · '+(m.status==='active'?'Terisi':m.status==='selection'?'Dalam Tahap Pemilihan':'Belum Terisi')));
      item.append(button('Edit',()=>{newLeader();Object.entries(m).forEach(([k,v])=>{if(k==='needs_ktp_name'&&leadershipForm.elements.needs_ktp_name)leadershipForm.elements.needs_ktp_name.checked=Boolean(v);else if(leadershipForm.elements[k]&&typeof v!=='object')leadershipForm.elements[k].value=v;});leadershipForm.elements.name.required=m.status==='active';showLeadershipPhoto(m.photo);leadershipForm.elements.name.focus();}),button('Hapus',async()=>{if(!confirm('Hapus '+(m.name || m.role)+' dari direktori publik?'))return;try{await persistLeadership({members:leadershipData.members.filter(x=>x.id!==m.id)});newLeader();setMessage(leadershipFeedback,'Data pengurus dihapus.','success');}catch(err){setMessage(leadershipFeedback,err.message,'error');}}));list.append(item);
    });});
  }
  leadershipForm.elements.status.onchange=()=>{leadershipForm.elements.name.required=leadershipForm.elements.status.value==='active';};
  leadershipForm.elements.photo.oninput=()=>showLeadershipPhoto(leadershipForm.elements.photo.value);
  document.getElementById('new-leader').onclick=newLeader;
  leadershipForm.onsubmit=async event=>{
    event.preventDefault();if(!leadershipForm.reportValidity())return;
    const submit=leadershipForm.querySelector('[type=submit]');submit.disabled=true;
    try{const raw=Object.fromEntries(new FormData(leadershipForm));if(Number(raw.period_end)<Number(raw.period_start))throw Error('Tahun akhir masa bakti harus sama atau setelah tahun awal.');
      if(raw.upload && raw.upload.size){const asset=await uploadImage(raw.upload,raw.alt || 'Foto profil '+raw.name);raw.photo=asset.url;raw.alt=asset.alt;}
      delete raw.upload;raw.id=raw.id || 'person-'+crypto.randomUUID();['level','order','period_start','period_end'].forEach(k=>raw[k]=Number(raw[k]));
      if(leadershipForm.elements.needs_ktp_name && leadershipForm.elements.needs_ktp_name.checked)raw.needs_ktp_name=true;else delete raw.needs_ktp_name;
      const existing=leadershipData.members.find(m=>m.id===raw.id);if(existing&&Array.isArray(existing.badges))raw.badges=existing.badges;
      const next=leadershipData.members.filter(m=>m.id!==raw.id).concat(raw);await persistLeadership({members:next});newLeader();setMessage(leadershipFeedback,'Kepengurusan tersimpan dan tersedia di direktori publik.','success');
    }catch(err){setMessage(leadershipFeedback,err.message,'error');}finally{submit.disabled=false;}
  };

  // Jembatan untuk modul yang dipisah (js/dashboard-content.js).
  window.DDPEDashboard = { request: adminRequest, uploadImage: uploadImage, has: has, node: node, setMessage: setMessage };
  initializeAuth();
})();