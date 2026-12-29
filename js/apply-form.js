(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var recruitmentId = params.get("recruitment_id") || "";
  var requestedTrack = (params.get("track") || "").toLowerCase();
  var previewMode = params.get("preview") === "batch1";

  var DRAFT_STORAGE_KEY = "ddpe_batch1_registration_draft_v1";
  var MINDDPE_WA_NUMBER = "6285754264682";

  var BATCH1_IDS = {
    dldpe: "57b1a0d9-1c35-4c27-8ff4-e5a37796fae3",
    didpe: "017045a0-7ea3-43a0-8bf8-1c92f4ae4d5d"
  };

  var TRACK_LABELS = {
    dldpe: "DLDPE — Duta Literasi Digital Papua Emas (Batch 1)",
    didpe: "DIDPE — Duta Inovasi Digital Papua Emas (Batch 1)"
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
  var button = document.getElementById("submit-application-btn") || (form && form.querySelector('button[type="submit"]'));
  var retryButton = document.getElementById("retry-submit-btn");
  var feedback = document.getElementById("application-feedback");
  var draftBar = document.getElementById("draft-status-bar");
  var draftStatusText = document.getElementById("draft-status-text");
  var draftClearBtn = document.getElementById("draft-clear-btn");
  var formMinDDPELink = document.getElementById("form-minddpe-link");

  function generateKey() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "";
  }

  var requestKey = generateKey();
  var recruitmentOpen = false;
  var isSimulatedPreview = false;
  var isSubmitting = false;
  var minimumAge = null;
  var activeTrack = "";
  var activeRecruitment = null;
  var lastSubmittedSnapshot = null;
  var draftTimer = null;

  var birthInput = document.getElementById("birth-date");
  var guardianSection = document.getElementById("guardian-section");
  var under17ConsentBox = document.getElementById("under17-consent-box");
  var ageHint = document.getElementById("age-hint");
  var igStep = document.getElementById("batch1-ig-step");
  var twibbonStep = document.getElementById("batch1-twibbon-step");
  var stepDataNum = document.getElementById("step-data-num");
  var igTaggedInput = document.getElementById("ig-tagged-friends");
  var igTaggedHelper = document.getElementById("ig-tagged-helper");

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

  function formatClockHHMM(date) {
    var d = date instanceof Date ? date : new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function showError(message, showRetry) {
    if (feedback) {
      feedback.textContent = message;
      feedback.dataset.state = "error";
    }
    if (retryButton) retryButton.hidden = !showRetry;
  }

  function clearFeedback() {
    if (feedback) {
      feedback.textContent = "";
      feedback.dataset.state = "";
    }
    if (retryButton) retryButton.hidden = true;
  }

  // --- Auto-Save Draft (localStorage, try/catch safe) ---
  function readDraftStore() {
    try {
      var raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_error) {
      return {};
    }
  }

  function writeDraftStore(store) {
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (_error) {
      return false;
    }
  }

  function draftBucketKey() {
    return recruitmentId || activeTrack || "default";
  }

  function collectFormDraftValues() {
    if (!form) return {};
    var values = {};
    Array.from(form.elements).forEach(function (el) {
      if (!el.name || el.name === "website" || el.name === "recruitment_id" || el.type === "file") return;
      if (el.type === "checkbox") {
        values[el.name] = Boolean(el.checked);
      } else if (el.type === "radio") {
        if (el.checked) values[el.name] = el.value;
      } else {
        values[el.name] = el.value;
      }
    });
    return values;
  }

  function hasAnyDraftContent(values) {
    if (!values || typeof values !== "object") return false;
    return Object.keys(values).some(function (key) {
      var val = values[key];
      if (typeof val === "boolean") return val === true;
      return typeof val === "string" && val.trim().length > 0;
    });
  }

  function updateDraftIndicator(savedAtIso, restored) {
    if (!draftBar || !draftStatusText) return;
    if (!savedAtIso) {
      draftBar.hidden = true;
      return;
    }
    var date = new Date(savedAtIso);
    var hhmm = Number.isNaN(date.getTime()) ? formatClockHHMM(new Date()) : formatClockHHMM(date);
    draftStatusText.textContent = restored
      ? "Draf otomatis dipulihkan dari perangkat ini • " + hhmm
      : "Draf otomatis tersimpan di perangkat ini • " + hhmm;
    draftBar.hidden = false;
  }

  function flushDraftSave() {
    if (draftTimer) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
    if (!recruitmentOpen || !form) return;
    var values = collectFormDraftValues();
    if (!hasAnyDraftContent(values)) return;
    var store = readDraftStore();
    if (!store.by_recruitment || typeof store.by_recruitment !== "object") store.by_recruitment = {};
    var nowIso = new Date().toISOString();
    store.by_recruitment[draftBucketKey()] = {
      recruitment_id: recruitmentId,
      track: activeTrack,
      saved_at: nowIso,
      submission_key: requestKey,
      values: values
    };
    if (writeDraftStore(store)) {
      updateDraftIndicator(nowIso, false);
    }
  }

  function scheduleDraftSave() {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraftSave, 300);
  }

  function clearCurrentDraft() {
    if (draftTimer) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
    try {
      var store = readDraftStore();
      if (store.by_recruitment && typeof store.by_recruitment === "object") {
        delete store.by_recruitment[draftBucketKey()];
      }
      var remainingKeys = store.by_recruitment ? Object.keys(store.by_recruitment) : [];
      if (!remainingKeys.length) {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } else {
        writeDraftStore(store);
      }
    } catch (_error) {}
    updateDraftIndicator("", false);
  }

  function restoreDraft() {
    if (!form) return;
    var store = readDraftStore();
    var entry = store.by_recruitment && store.by_recruitment[draftBucketKey()];
    if (!entry || !entry.values || typeof entry.values !== "object") return;
    if (!hasAnyDraftContent(entry.values)) return;
    Array.from(form.elements).forEach(function (el) {
      if (!el.name || !(el.name in entry.values) || el.type === "file" || el.name === "website" || el.name === "recruitment_id") return;
      var saved = entry.values[el.name];
      if (el.type === "checkbox") {
        el.checked = Boolean(saved);
      } else if (el.type === "radio") {
        el.checked = el.value === saved;
      } else if (typeof saved === "string") {
        el.value = saved;
      }
    });
    if (entry.submission_key && /^[0-9a-f-]{36}$/i.test(entry.submission_key)) {
      requestKey = entry.submission_key;
    }
    updateDraftIndicator(entry.saved_at, true);
  }

  // --- Dynamic MinDDPE WhatsApp URL Builder ---
  function activeProgramLabel() {
    if (TRACK_LABELS[activeTrack]) return TRACK_LABELS[activeTrack];
    return (activeRecruitment && activeRecruitment.title) || "Duta Batch 1 DDPE";
  }

  function cleanValOrDash(value) {
    var trimmed = typeof value === "string" ? value.trim() : "";
    return trimmed || "-";
  }

  function buildMinDDPEUrl(registrationId, snapshotOverride) {
    var data = snapshotOverride || (form ? Object.fromEntries(new FormData(form).entries()) : {});
    var regText = registrationId ? String(registrationId).trim() : "Belum Submit (menyusul)";
    var nama = cleanValOrDash(data.full_name);
    var pilar = activeProgramLabel();
    var rawIg = cleanValOrDash(data.instagram_username);
    var ig = rawIg !== "-" && !rawIg.startsWith("@") ? "@" + rawIg : rawIg;
    var instansi = cleanValOrDash(data.school_or_institution);
    var tagged = cleanValOrDash(data.ig_tagged_friends);

    var text = [
      "Halo MinDDPE! Saya sudah mengisi formulir pendaftaran Duta Batch 1.",
      "",
      "ID Pendaftaran: " + regText,
      "Nama Lengkap: " + nama,
      "Pilihan Program/Pilar: " + pilar,
      "Username Instagram: " + ig,
      "Asal Sekolah/Kampus/Instansi: " + instansi,
      "3 Akun Teman yang Di-tag: " + tagged,
      "",
      'Berikut saya lampirkan screenshot bukti follow 3 akun (@ddpe.id, @dldpe.id, @didpe.id) dan komentar "Gass!!🔥" (tag 3 teman). Terima kasih!'
    ].join("\n");

    return "https://wa.me/" + MINDDPE_WA_NUMBER + "?text=" + encodeURIComponent(text);
  }

  function syncMinDDPELinks() {
    if (formMinDDPELink) {
      var ref = (lastSubmittedSnapshot && lastSubmittedSnapshot.reference) || "";
      formMinDDPELink.href = buildMinDDPEUrl(ref);
    }
  }

  function checkTaggedFriendsHelper() {
    if (!igTaggedInput || !igTaggedHelper) return;
    var val = igTaggedInput.value.toLowerCase();
    var mentionsOfficial = /@?(ddpe\.id|dldpe\.id|didpe\.id)\b/.test(val);
    if (mentionsOfficial) {
      igTaggedHelper.textContent = "Perhatian: isi username 3 akun TEMAN kamu (bukan akun resmi @ddpe.id / @dldpe.id / @didpe.id). Contoh: @budi, @siti, @yohanes";
      igTaggedHelper.classList.add("is-warn");
    } else {
      igTaggedHelper.textContent = "Contoh: @teman1, @teman2, @teman3 (jangan isi akun resmi @ddpe.id / @dldpe.id / @didpe.id).";
      igTaggedHelper.classList.remove("is-warn");
    }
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

  function collectSnapshot(referenceCode) {
    var data = new FormData(form);
    return {
      track: activeTrack || "dldpe",
      full_name: String(data.get("full_name") || ""),
      birth_date: String(data.get("birth_date") || ""),
      age: currentAge(),
      school_or_institution: String(data.get("school_or_institution") || ""),
      instagram_username: String(data.get("instagram_username") || ""),
      ig_tagged_friends: String(data.get("ig_tagged_friends") || ""),
      regency: String(data.get("regency") || ""),
      province: String(data.get("province") || ""),
      whatsapp: String(data.get("whatsapp") || ""),
      email: String(data.get("email") || ""),
      guardian_name: String(data.get("guardian_name") || ""),
      guardian_relationship: String(data.get("guardian_relationship") || ""),
      guardian_whatsapp: String(data.get("guardian_whatsapp") || ""),
      reference: referenceCode || ""
    };
  }

  function setupBatch1Widgets(trackKey) {
    var isAmbassadorBatch = trackKey === "dldpe" || trackKey === "didpe";
    if (igStep) igStep.hidden = !isAmbassadorBatch;
    if (twibbonStep) twibbonStep.hidden = !isAmbassadorBatch;
    if (stepDataNum) stepDataNum.textContent = isAmbassadorBatch ? "3" : "1";

    var igUserInput = document.getElementById("instagram-username");
    var igCheckInput = document.getElementById("ig-followed-confirmed");
    var igCommentCheckInput = document.getElementById("ig-comment-confirmed");
    var twibbonUrlInput = document.getElementById("twibbon-url");
    if (igUserInput) igUserInput.required = isAmbassadorBatch;
    if (igTaggedInput) igTaggedInput.required = isAmbassadorBatch;
    if (igCheckInput) igCheckInput.required = isAmbassadorBatch;
    if (igCommentCheckInput) igCommentCheckInput.required = isAmbassadorBatch;
    if (twibbonUrlInput) twibbonUrlInput.required = false;

    if (!isAmbassadorBatch) return;

    // 1. MinDDPE button: flush draft immediately before opening WhatsApp
    if (formMinDDPELink && !formMinDDPELink.dataset.bound) {
      formMinDDPELink.dataset.bound = "1";
      var prepareMinDDPE = function () {
        flushDraftSave();
        syncMinDDPELinks();
      };
      formMinDDPELink.addEventListener("pointerdown", prepareMinDDPE);
      formMinDDPELink.addEventListener("click", prepareMinDDPE);
    }

    // 2. Twibbon Gen Z Studio (100% client-side, never blocks submission)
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

    // 3. Under-18 Printable Consent Letter Button
    var printBtn = document.getElementById("print-consent-letter-btn");
    if (printBtn && !printBtn.dataset.bound) {
      printBtn.dataset.bound = "1";
      printBtn.addEventListener("click", function () {
        flushDraftSave();
        if (window.DDPEConsentLetter) {
          window.DDPEConsentLetter.openPrintable(collectSnapshot(""));
        }
      });
    }
  }

  function bindAutoSaveEvents() {
    if (!form || form.dataset.draftBound) return;
    form.dataset.draftBound = "1";

    var handleFieldMutation = function () {
      syncMinDDPELinks();
      checkTaggedFriendsHelper();
      scheduleDraftSave();
    };
    form.addEventListener("input", handleFieldMutation);
    form.addEventListener("change", handleFieldMutation);

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushDraftSave();
    });
    window.addEventListener("pagehide", flushDraftSave);
    window.addEventListener("beforeunload", flushDraftSave);

    if (draftClearBtn) {
      draftClearBtn.addEventListener("click", function () {
        if (!window.confirm("Hapus semua isian draf yang tersimpan di perangkat ini dan mulai ulang formulir?")) return;
        clearCurrentDraft();
        form.reset();
        requestKey = generateKey();
        lastSubmittedSnapshot = null;
        refreshAge();
        checkTaggedFriendsHelper();
        syncMinDDPELinks();
        clearFeedback();
        if (twibbonStudio) {
          twibbonStudio.setCandidateName("");
          var captionBox = document.getElementById("twibbon-caption-preview");
          if (captionBox) captionBox.textContent = twibbonStudio.getCaption();
        }
      });
    }

    if (retryButton) {
      retryButton.addEventListener("click", function () {
        if (typeof form.requestSubmit === "function") form.requestSubmit();
        else form.dispatchEvent(new Event("submit", { cancelable: true }));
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
    var minddpeBox = document.getElementById("success-minddpe-box");
    var minddpeLink = document.getElementById("success-minddpe-link");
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

    var isAmbassadorBatch = activeTrack === "dldpe" || activeTrack === "didpe";
    if (minddpeBox) minddpeBox.hidden = !isAmbassadorBatch;
    if (minddpeLink && isAmbassadorBatch) {
      minddpeLink.href = buildMinDDPEUrl(referenceCode, snapshot);
    }

    var waInfo = WA_GROUPS[activeTrack];
    if (waEl && waInfo) {
      waEl.href = waInfo.url;
      waEl.textContent = "👥 Gabung " + waInfo.label + " ↗";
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
      if (!birthInput.dataset.boundAge) {
        birthInput.dataset.boundAge = "1";
        birthInput.addEventListener("input", refreshAge);
      }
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
    restoreDraft();
    refreshAge();
    checkTaggedFriendsHelper();
    syncMinDDPELinks();
    if (twibbonStudio) {
      var fullNameEl = document.getElementById("full-name");
      if (fullNameEl && fullNameEl.value) {
        twibbonStudio.setCandidateName(fullNameEl.value);
        var captionBox = document.getElementById("twibbon-caption-preview");
        if (captionBox) captionBox.textContent = twibbonStudio.getCaption();
      }
    }
    bindAutoSaveEvents();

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

  function validateFormFriendly() {
    var invalid = form.querySelector(":invalid");
    if (!invalid) return true;
    invalid.scrollIntoView({ behavior: "smooth", block: "center" });
    if (typeof invalid.reportValidity === "function") invalid.reportValidity();
    var labelEl = invalid.closest("label");
    var fieldName = labelEl ? labelEl.childNodes[0] && labelEl.childNodes[0].textContent.trim() : "";
    showError("Lengkapi kolom yang wajib diisi" + (fieldName ? " (" + fieldName + ")" : "") + ". Jawaban lain tetap aman tersimpan.", false);
    return false;
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!recruitmentOpen || !requestKey || isSubmitting) return;
    flushDraftSave();
    if (!validateFormFriendly()) return;

    var ageNow = currentAge();
    if (ageNow === null) return showError("Tanggal lahir tidak valid.", false);
    if (minimumAge !== null && ageNow < minimumAge) {
      return showError("Usia minimum program ini " + minimumAge + " tahun. Pendaftaran tidak dapat dikirim.", false);
    }

    var snapshot = collectSnapshot("");
    isSubmitting = true;
    button.disabled = true;
    if (retryButton) retryButton.hidden = true;
    var defaultBtnHtml = button.innerHTML;
    button.textContent = isSimulatedPreview ? "Memvalidasi simulasi…" : "Menyimpan pendaftaran…";
    feedback.textContent = isSimulatedPreview ? "Memvalidasi formulir mode uji coba…" : "Mengirim dan menyimpan pendaftaran ke server DDPE…";
    feedback.dataset.state = "";

    if (isSimulatedPreview) {
      var fakeRef = "DUTA-B1-TEST";
      snapshot.reference = fakeRef;
      lastSubmittedSnapshot = snapshot;
      feedback.textContent = "Simulasi uji coba selesai (" + fakeRef + "). Tidak ada data palsu yang disimpan ke database produksi.";
      feedback.dataset.state = "success";
      button.textContent = "Simulasi Selesai";
      isSubmitting = false;
      showSuccessPanel(
        fakeRef,
        "Semua fitur (Tombol Kirim Bukti ke MinDDPE, Auto-Save Draf, Twibbon, validasi usia 15+, Surat Izin Orang Tua otomatis < 18 thn, dan tombol Grup WhatsApp) berfungsi normal.",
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
    payload.wa_proof_planned = data.has("wa_proof_planned");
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
      var result = await response.json().catch(function () { return {}; });
      var confirmedId = result && (result.registration_id || result.reference);
      if (!response.ok || !result.saved || !confirmedId) {
        var errors = {
          recruitment_closed: "Pendaftaran baru saja ditutup. Data belum disimpan.",
          already_submitted: "Alamat email ini sudah digunakan untuk pendaftaran pada angkatan ini.",
          too_many_attempts: "Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.",
          age_requirement_not_met: "Usia Anda belum memenuhi batas minimum program ini. Data belum disimpan.",
          guardian_required: "Lengkapi data dan persetujuan orang tua/wali untuk peserta di bawah 18 tahun. Data belum disimpan.",
          invalid_birth_date: "Tanggal lahir tidak valid. Data belum disimpan.",
          check_required_fields: "Periksa kembali isian yang wajib diisi (termasuk motivasi minimal 20 karakter). Data belum disimpan.",
          submission_service_not_configured: "Layanan pendaftaran sedang gangguan sementara. Drafmu tetap aman — klik Coba Kirim Ulang.",
          submission_not_saved: "Server belum berhasil menyimpan pendaftaran. Drafmu tetap aman — klik Coba Kirim Ulang."
        };
        throw new Error(errors[result.error] || "Pendaftaran belum tersimpan ke server. Drafmu tetap aman — periksa koneksi lalu klik Coba Kirim Ulang.");
      }

      // Hapus draf HANYA SETELAH backend mengonfirmasi HTTP 2xx + registration_id valid!
      clearCurrentDraft();
      snapshot.reference = confirmedId;
      lastSubmittedSnapshot = snapshot;
      var notificationMessage = result.notification === "sent"
        ? "Notifikasi pendaftaran telah dikirim ke pengelola DDPE."
        : "Data pendaftaranmu sudah masuk permanen ke database panitia DDPE.";
      feedback.textContent = "Pendaftaran tersimpan! ID Pendaftaran: " + confirmedId + ". " + notificationMessage;
      feedback.dataset.state = "success";
      showSuccessPanel(
        confirmedId,
        "Simpan ID Pendaftaran ini (" + confirmedId + ") dan kirimkan screenshot bukti follow + komentar ke MinDDPE lewat tombol hijau di bawah. " + (snapshot.age !== null && snapshot.age < CONSENT_LETTER_AGE ? "Karena usia kamu di bawah 18 tahun, pastikan mencetak Surat Izin Orang Tua, tanda tangan orang tua/wali, lalu kirim foto/scan & serahkan ke panitia sebelum 25 Januari 2027." : ""),
        snapshot
      );
      form.reset();
      requestKey = generateKey();
      button.textContent = "Terkirim ✓";
    } catch (error) {
      showError(error.message || "Pendaftaran belum tersimpan. Drafmu tetap aman — klik Coba Kirim Ulang.", true);
      button.disabled = false;
      button.innerHTML = defaultBtnHtml;
    } finally {
      isSubmitting = false;
    }
  });

  loadRecruitment();
})();