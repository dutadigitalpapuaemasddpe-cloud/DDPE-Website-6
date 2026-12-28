(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var recruitmentId = params.get("recruitment_id") || "";
  var requestedTrack = (params.get("track") || "").toLowerCase();
  var previewMode = params.get("preview") === "batch1";

  var BATCH1_IDS = {
    dldpe: "57b1a0d9-1c35-4c27-8ff4-e5a37796fae3",
    didpe: "017045a0-7ea3-43a0-8bf8-1c92f4ae4d5d"
  };

  var WA_GROUPS = {
    dldpe: {
      label: "Grup WhatsApp Kandidat DLDPE Batch 1",
      url: "https://chat.whatsapp.com/GWbg1eJtWpbCggxBCYhN7O?s=cl&p=i&iam=2"
    },
    didpe: {
      label: "Grup WhatsApp Kandidat DIDPE Batch 1",
      url: "https://chat.whatsapp.com/D1249BJqNTx3k4twGA02gq?s=cl&p=i&iam=2"
    }
  };

  var state = document.getElementById("application-state");
  var previewBanner = document.getElementById("preview-banner");
  var shell = document.getElementById("application-shell");
  var form = document.getElementById("application-form");
  var button = form && form.querySelector('button[type="submit"]');
  var feedback = document.getElementById("application-feedback");
  var requestKey = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : "";

  var recruitmentOpen = false;
  var isSimulatedPreview = false;
  var minimumAge = null;
  var activeTrack = "";
  var activeRecruitment = null;
  var followProofDataUri = "";
  var lastSubmittedSnapshot = null;

  var birthInput = document.getElementById("birth-date");
  var guardianSection = document.getElementById("guardian-section");
  var under17ConsentBox = document.getElementById("under17-consent-box");
  var ageHint = document.getElementById("age-hint");
  var igStep = document.getElementById("batch1-ig-step");
  var twibbonStep = document.getElementById("batch1-twibbon-step");
  var stepDataNum = document.getElementById("step-data-num");

  var ADULT_AGE = 18;
  var CONSENT_LETTER_AGE = 18;
  var WIT_OFFSET_MS = 9 * 3600 * 1000;
  var twibbonStudio = null;

  // Aturan yang sama dengan api/_lib/age.js dan fungsi SQL ddpe_age_on: tanggal acuan = hari ini di WIT.
  function witToday() { return new Date(Date.now() + WIT_OFFSET_MS).toISOString().slice(0, 10); }
  function ageOn(birth, reference) {
    var b = birth.split("-").map(Number), r = reference.split("-").map(Number);
    return r[0] - b[0] - (r[1] < b[1] || (r[1] === b[1] && r[2] < b[2]) ? 1 : 0);
  }
  function currentAge() {
    var value = birthInput && birthInput.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "") || value > witToday()) return null;
    return ageOn(value, witToday());
  }

  function refreshAge() {
    var age = currentAge();
    var minRequired = minimumAge !== null ? minimumAge : 15;
    var minor = age !== null && age < ADULT_AGE;
    var needsLetter = age !== null && age < CONSENT_LETTER_AGE;
    if (guardianSection) {
      guardianSection.hidden = !minor;
      guardianSection.querySelectorAll("input, select").forEach(function (field) {
        if (field.name !== "guardian_email") field.required = minor;
      });
    }
    if (under17ConsentBox) {
      under17ConsentBox.hidden = !needsLetter;
    }
    if (!ageHint) return;
    if (age === null) {
      ageHint.textContent = "Usia dihitung dari tanggal lahir pada hari pendaftaran (WIT). Minimal usia " + minRequired + "+ tahun.";
    } else if (minimumAge !== null && age < minimumAge) {
      ageHint.textContent = "Usia Anda " + age + " tahun. Usia minimum program ini " + minimumAge + " tahun.";
    } else if (needsLetter) {
      ageHint.textContent = "Usia Anda " + age + " tahun: wajib persetujuan & cetak Surat Izin Orang Tua (bagian bawah otomatis muncul).";
    } else {
      ageHint.textContent = "Usia Anda " + age + " tahun pada hari ini — memenuhi syarat usia " + minRequired + "+ tahun.";
    }
  }

  function showError(message) {
    feedback.textContent = message;
    feedback.dataset.state = "error";
  }

  function collectConsentSnapshot(referenceCode) {
    var data = new FormData(form);
    return {
      track: activeTrack || "dldpe",
      full_name: data.get("full_name") || "",
      birth_date: data.get("birth_date") || "",
      age: currentAge(),
      school_or_institution: data.get("school_or_institution") || "",
      regency: data.get("regency") || "",
      province: data.get("province") || "",
      whatsapp: data.get("whatsapp") || "",
      email: data.get("email") || "",
      guardian_name: data.get("guardian_name") || "",
      guardian_relationship: data.get("guardian_relationship") || "",
      guardian_whatsapp: data.get("guardian_whatsapp") || "",
      reference: referenceCode || ""
    };
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("read_failed")); };
      reader.onload = function (evt) {
        var img = new Image();
        img.onerror = function () { reject(new Error("decode_failed")); };
        img.onload = function () {
          var maxW = 1000;
          var scale = Math.min(1, maxW / (img.naturalWidth || img.width || 1));
          var w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
          var h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
          var canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var uri = canvas.toDataURL("image/jpeg", 0.78);
          resolve(uri);
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function setupBatch1Widgets(trackKey) {
    var isAmbassadorBatch = trackKey === "dldpe" || trackKey === "didpe";
    if (igStep) igStep.hidden = !isAmbassadorBatch;
    if (twibbonStep) twibbonStep.hidden = !isAmbassadorBatch;
    if (stepDataNum) stepDataNum.textContent = isAmbassadorBatch ? "3" : "1";

    var igUserInput = document.getElementById("instagram-username");
    var igTaggedInput = document.getElementById("ig-tagged-friends");
    var igCheckInput = document.getElementById("ig-followed-confirmed");
    var igCommentCheckInput = document.getElementById("ig-comment-confirmed");
    var twibbonUrlInput = document.getElementById("twibbon-url");
    if (igUserInput) igUserInput.required = isAmbassadorBatch;
    if (igTaggedInput) igTaggedInput.required = isAmbassadorBatch;
    if (igCheckInput) igCheckInput.required = isAmbassadorBatch;
    if (igCommentCheckInput) igCommentCheckInput.required = isAmbassadorBatch;
    if (twibbonUrlInput) twibbonUrlInput.required = isAmbassadorBatch;

    if (!isAmbassadorBatch) return;

    // 1. Follow Proof Image Upload
    var proofInput = document.getElementById("follow-proof-input");
    var proofWrap = document.getElementById("follow-proof-preview-wrap");
    var proofImg = document.getElementById("follow-proof-preview");
    var proofStatus = document.getElementById("follow-proof-status");
    var proofClear = document.getElementById("follow-proof-clear");

    if (proofInput && !proofInput.dataset.bound) {
      proofInput.dataset.bound = "1";
      proofInput.addEventListener("change", async function () {
        var file = proofInput.files && proofInput.files[0];
        if (!file) return;
        try {
          if (proofStatus) proofStatus.textContent = "Mengompres gambar…";
          if (proofWrap) proofWrap.hidden = false;
          followProofDataUri = await compressImageFile(file);
          if (proofImg) proofImg.src = followProofDataUri;
          var kb = Math.round((followProofDataUri.length * 3) / 4 / 1024);
          if (proofStatus) proofStatus.textContent = "Bukti follow siap dikirim (" + kb + " KB)";
        } catch (_err) {
          followProofDataUri = "";
          if (proofStatus) proofStatus.textContent = "Gagal membaca gambar. Coba pilih file JPG/PNG lain.";
        }
      });
    }
    if (proofClear && !proofClear.dataset.bound) {
      proofClear.dataset.bound = "1";
      proofClear.addEventListener("click", function () {
        followProofDataUri = "";
        if (proofInput) proofInput.value = "";
        if (proofWrap) proofWrap.hidden = true;
      });
    }

    // 2. Twibbon Gen Z Studio
    var canvas = document.getElementById("twibbon-canvas");
    var captionBox = document.getElementById("twibbon-caption-preview");
    var zoomSlider = document.getElementById("twibbon-zoom");
    if (canvas && window.DDPETwibbonStudio) {
      twibbonStudio = window.DDPETwibbonStudio.create({
        canvas: canvas,
        track: trackKey,
        onZoomSync: function (z) { if (zoomSlider) zoomSlider.value = String(z); }
      });
      if (captionBox && twibbonStudio) captionBox.textContent = twibbonStudio.getCaption();

      var photoInput = document.getElementById("twibbon-photo-input");
      var resetBtn = document.getElementById("twibbon-reset-btn");
      var downloadBtn = document.getElementById("twibbon-download-btn");
      var copyBtn = document.getElementById("twibbon-copy-caption-btn");
      var fullNameInput = document.getElementById("full-name");

      if (photoInput && !photoInput.dataset.bound) {
        photoInput.dataset.bound = "1";
        photoInput.addEventListener("change", function () {
          var file = photoInput.files && photoInput.files[0];
          if (file && twibbonStudio) twibbonStudio.setPhotoFile(file);
        });
      }
      if (zoomSlider && !zoomSlider.dataset.bound) {
        zoomSlider.dataset.bound = "1";
        zoomSlider.addEventListener("input", function () {
          if (twibbonStudio) twibbonStudio.setZoom(zoomSlider.value);
        });
      }
      if (resetBtn && !resetBtn.dataset.bound) {
        resetBtn.dataset.bound = "1";
        resetBtn.addEventListener("click", function () {
          if (twibbonStudio) twibbonStudio.resetPosition();
        });
      }
      if (downloadBtn && !downloadBtn.dataset.bound) {
        downloadBtn.dataset.bound = "1";
        downloadBtn.addEventListener("click", function () {
          if (twibbonStudio) twibbonStudio.download();
        });
      }
      if (copyBtn && !copyBtn.dataset.bound) {
        copyBtn.dataset.bound = "1";
        copyBtn.addEventListener("click", async function () {
          if (!twibbonStudio) return;
          var text = twibbonStudio.getCaption();
          try {
            await navigator.clipboard.writeText(text);
            copyBtn.textContent = "✅ Caption Disalin!";
            setTimeout(function () { copyBtn.textContent = "📋 Salin Caption Instagram"; }, 2200);
          } catch (_err) {
            window.prompt("Salin caption berikut untuk Instagram:", text);
          }
        });
      }
      if (fullNameInput && !fullNameInput.dataset.boundTwibbon) {
        fullNameInput.dataset.boundTwibbon = "1";
        fullNameInput.addEventListener("input", function () {
          if (!twibbonStudio) return;
          twibbonStudio.setCandidateName(fullNameInput.value);
          if (captionBox) captionBox.textContent = twibbonStudio.getCaption();
        });
      }
    }

    // 3. Under-17 Printable Consent Letter Button
    var printBtn = document.getElementById("print-consent-letter-btn");
    if (printBtn && !printBtn.dataset.bound) {
      printBtn.dataset.bound = "1";
      printBtn.addEventListener("click", function () {
        if (window.DDPEConsentLetter) {
          window.DDPEConsentLetter.openPrintable(collectConsentSnapshot(""));
        }
      });
    }
  }

  function showSuccessPanel(referenceCode, extraMessage, snapshot) {
    var panel = document.getElementById("batch1-success-panel");
    var badgeEl = document.getElementById("success-badge");
    var titleEl = document.getElementById("success-title");
    var refEl = document.getElementById("success-ref-code");
    var msgEl = document.getElementById("success-message");
    var waEl = document.getElementById("success-wa-link");
    var printSuccessBtn = document.getElementById("success-print-consent-btn");

    if (!panel) return;
    panel.hidden = false;
    if (badgeEl) badgeEl.textContent = isSimulatedPreview ? "Simulasi Uji Coba Berhasil" : "Pendaftaran Terkonfirmasi";
    if (titleEl) {
      titleEl.textContent = isSimulatedPreview
        ? "Uji Coba Berhasil! Begini Tampilan Setelah Pendaftar Mengirim Data"
        : "Selamat! Pendaftaran Batch 1 Kamu Sudah Tersimpan 🎉";
    }
    if (refEl) refEl.textContent = referenceCode;
    if (msgEl) msgEl.textContent = extraMessage;

    var waInfo = WA_GROUPS[activeTrack];
    if (waEl && waInfo) {
      waEl.href = waInfo.url;
      waEl.textContent = "💬 Gabung " + waInfo.label + " ↗";
      waEl.hidden = false;
    } else if (waEl) {
      waEl.hidden = true;
    }

    if (printSuccessBtn) {
      var needLetter = snapshot && snapshot.age !== null && snapshot.age < CONSENT_LETTER_AGE;
      printSuccessBtn.hidden = !needLetter;
      if (needLetter && !printSuccessBtn.dataset.bound) {
        printSuccessBtn.dataset.bound = "1";
        printSuccessBtn.addEventListener("click", function () {
          if (window.DDPEConsentLetter && lastSubmittedSnapshot) {
            window.DDPEConsentLetter.openPrintable(lastSubmittedSnapshot);
          }
        });
      }
    }
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function activateRecruitment(recruitment, simulated) {
    activeRecruitment = recruitment;
    recruitmentId = recruitment.id;
    activeTrack = String(recruitment.pillar_id || requestedTrack || "").toLowerCase();
    minimumAge = Number.isInteger(recruitment.minimum_age) ? recruitment.minimum_age : 15;
    isSimulatedPreview = Boolean(simulated);
    recruitmentOpen = true;

    if (previewBanner) previewBanner.hidden = !isSimulatedPreview;
    if (birthInput) {
      birthInput.max = witToday();
      birthInput.addEventListener("input", refreshAge);
    }

    state.hidden = true;
    shell.hidden = false;
    document.getElementById("recruitment-id").value = recruitment.id;
    document.getElementById("recruitment-title").textContent = recruitment.title;
    document.getElementById("application-kind").textContent = recruitment.kind === "volunteer"
      ? "Pendaftaran Relawan"
      : "Pendaftaran Duta · Angkatan Pertama (Batch 1)";
    document.getElementById("recruitment-details").textContent = [recruitment.scope, recruitment.requirements].filter(Boolean).join("\n\n");
    if (minimumAge !== null) {
      document.getElementById("recruitment-details").textContent += "\n\nSyarat usia: " + minimumAge + "+ tahun (pelajar SMP/SMA/SMK, mahasiswa, & pemuda seluruh Papua). Peserta di bawah 18 tahun otomatis mendapat Surat Izin Orang Tua siap cetak.";
    }
    document.getElementById("recruitment-deadline").textContent = recruitment.closes_at
      ? "Pendaftaran ditutup " + new Date(recruitment.closes_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jayapura" }) + " WIT."
      : "Jadwal penutupan belum dicantumkan.";

    setupBatch1Widgets(activeTrack);
    refreshAge();

    if (!requestKey) {
      button.disabled = true;
      showError("Browser tidak dapat membuat kunci pengiriman aman. Buka halaman melalui HTTPS.");
    }
  }

  async function loadRecruitment() {
    if (!recruitmentId && (requestedTrack === "dldpe" || requestedTrack === "didpe")) {
      recruitmentId = BATCH1_IDS[requestedTrack];
    }
    if (!recruitmentId) {
      state.textContent = "Pilih kesempatan dari halaman Terlibat (Pendaftaran DLDPE atau Pendaftaran DIDPE) untuk membuka formulir yang sesuai.";
      return;
    }
    try {
      var response = await fetch("/api/public-recruitments?id=" + encodeURIComponent(recruitmentId), { cache: "no-store" });
      if (!response.ok) throw new Error("recruitment_lookup_failed");
      var payload = await response.json();
      var openList = Array.isArray(payload.recruitments) ? payload.recruitments : [];
      var upcomingList = Array.isArray(payload.upcoming) ? payload.upcoming : [];
      var recruitment = openList[0] || null;
      var upcoming = upcomingList[0] || null;
      var now = Date.now();

      if (recruitment && (!recruitment.opens_at || Date.parse(recruitment.opens_at) <= now) && (!recruitment.closes_at || Date.parse(recruitment.closes_at) > now)) {
        activateRecruitment(recruitment, false);
        return;
      }

      if (previewMode && upcoming) {
        activateRecruitment(upcoming, true);
        return;
      }

      if (upcoming && upcoming.opens_at) {
        var openLabel = new Date(upcoming.opens_at).toLocaleString("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jayapura" });
        state.textContent = "Pendaftaran " + upcoming.title + " belum dibuka untuk umum. Pendaftaran dibuka otomatis pada " + openLabel + " WIT. Silakan kembali pada jadwal tersebut atau unduh panduan pendaftarannya terlebih dahulu.";
        return;
      }

      state.textContent = "Pendaftaran ini tidak sedang dibuka. Kembali ke halaman Terlibat untuk melihat status terbaru.";
    } catch (_error) {
      state.textContent = "Status belum dapat diverifikasi karena layanan sedang tidak tersedia. Coba muat ulang halaman.";
    }
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!recruitmentOpen || !form.reportValidity() || !requestKey) return;
    var ageNow = currentAge();
    if (ageNow === null) return showError("Tanggal lahir tidak valid.");
    if (minimumAge !== null && ageNow < minimumAge) {
      return showError("Usia minimum program ini " + minimumAge + " tahun. Pendaftaran tidak dapat dikirim.");
    }
    var isAmbassadorBatch = activeTrack === "dldpe" || activeTrack === "didpe";
    if (isAmbassadorBatch && !followProofDataUri) {
      return showError("Silakan unggah screenshot bukti follow 3 akun IG (@ddpe.id, @dldpe.id, @didpe.id) & komentar \"Gass!!🔥\" terlebih dahulu.");
    }

    var snapshot = collectConsentSnapshot("");
    button.disabled = true;
    feedback.textContent = isSimulatedPreview ? "Memvalidasi formulir mode uji coba…" : "Mengirim dan menyimpan pendaftaran…";
    feedback.dataset.state = "";

    if (isSimulatedPreview) {
      var fakeRef = "DDPE-TEST-" + String(Math.floor(100000 + Math.random() * 900000));
      snapshot.reference = fakeRef;
      lastSubmittedSnapshot = snapshot;
      feedback.textContent = "Simulasi uji coba selesai (" + fakeRef + "). Tidak ada data palsu yang disimpan ke database produksi.";
      feedback.dataset.state = "success";
      button.textContent = "Simulasi Selesai";
      showSuccessPanel(
        fakeRef,
        "Semua fitur (Bukti Follow & Komen \"Gass!!🔥\", Twibbon, validasi usia 15+, Surat Izin Orang Tua otomatis < 18 thn, dan tombol Grup WhatsApp) berfungsi normal. Mulai Selasa, 29 Desember 2026 pukul 00:00 WIT, data pendaftar otomatis tersimpan ke database DDPE & Rekap Google Drive.",
        snapshot
      );
      return;
    }

    var data = new FormData(form);
    var payload = Object.fromEntries(data.entries());
    payload.kind = "application";
    payload.submission_key = requestKey;
    payload.recruitment_id = recruitmentId;
    payload.data_consent = data.has("data_consent");
    payload.truthful_statement = data.has("truthful_statement");
    payload.guardian_consent = data.has("guardian_consent");
    payload.ig_followed_confirmed = data.has("ig_followed_confirmed");
    payload.ig_comment_confirmed = data.has("ig_comment_confirmed");
    if (followProofDataUri) payload.follow_proof_image = followProofDataUri;
    delete payload.age;
    if (ageNow >= ADULT_AGE) {
      ["guardian_name", "guardian_relationship", "guardian_whatsapp", "guardian_email", "guardian_consent"].forEach(function (key) {
        delete payload[key];
      });
    }

    try {
      var response = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      var result = await response.json();
      if (!response.ok) {
        var errors = {
          recruitment_closed: "Pendaftaran baru saja ditutup. Data belum disimpan.",
          already_submitted: "Alamat email ini sudah digunakan untuk pendaftaran pada angkatan ini.",
          too_many_attempts: "Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.",
          age_requirement_not_met: "Usia Anda belum memenuhi batas minimum program ini. Data belum disimpan.",
          guardian_required: "Lengkapi data dan persetujuan orang tua/wali untuk peserta di bawah 18 tahun. Data belum disimpan.",
          invalid_birth_date: "Tanggal lahir tidak valid. Data belum disimpan.",
          invalid_follow_proof: "Format gambar bukti follow tidak valid. Gunakan file JPG, PNG, atau WebP.",
          follow_proof_too_large: "Ukuran gambar bukti follow terlalu besar. Pilih gambar lain.",
          check_required_fields: "Periksa kembali isian yang wajib diisi. Data belum disimpan."
        };
        throw new Error(errors[result.error] || "Pendaftaran belum tersimpan. Periksa koneksi dan coba lagi.");
      }
      snapshot.reference = result.reference;
      lastSubmittedSnapshot = snapshot;
      var notificationMessage = result.notification === "sent"
        ? "Notifikasi pendaftaran telah dikirim ke pengelola DDPE."
        : "Data pendaftaranmu sudah masuk dengan aman ke sistem panitia DDPE.";
      feedback.textContent = "Pendaftaran tersimpan. Nomor referensi: " + result.reference + ". " + notificationMessage;
      feedback.dataset.state = "success";
      showSuccessPanel(
        result.reference,
        "Simpan nomor referensi ini untuk verifikasi panitia. " + notificationMessage + (snapshot.age !== null && snapshot.age < CONSENT_LETTER_AGE ? " Karena usia kamu di bawah 18 tahun, pastikan mencetak Surat Izin Orang Tua, tanda tangan orang tua/wali, lalu kirim foto/scan & serahkan ke panitia sebelum 25 Januari 2027." : ""),
        snapshot
      );
      form.reset();
      button.textContent = "Terkirim";
    } catch (error) {
      showError(error.message || "Pendaftaran belum tersimpan. Periksa koneksi dan coba lagi.");
      button.disabled = false;
    }
  });

  loadRecruitment();
})();