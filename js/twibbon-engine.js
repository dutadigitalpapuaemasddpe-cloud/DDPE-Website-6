(function (global) {
  "use strict";

  var SIZE = 1080;
  var MAX_PHOTO_SIDE = 1600;
  var MINDDPE_WA_NUMBER = "6285754264682";

  var TRACKS = {
    dldpe: {
      key: "dldpe",
      code: "DLDPE",
      title: "Duta Literasi Digital Papua Emas",
      shortTitle: "DLDPE (Literasi Digital)",
      frameUrl: "assets/batch1/twibbon-dldpe-batch1.png",
      placeholderBg: "#f5f0ff",
      placeholderInk: "#2d1057",
      hashtag: "#DLDPEBatch1 #DutaLiterasiDigitalPapuaEmas #DDPEBatch1 #PapuaEmasDigital #PemudaPapuaBerkarya"
    },
    didpe: {
      key: "didpe",
      code: "DIDPE",
      title: "Duta Inovasi Digital Papua Emas",
      shortTitle: "DIDPE (Inovasi Digital)",
      frameUrl: "assets/batch1/twibbon-didpe-batch1.png",
      placeholderBg: "#eefaf4",
      placeholderInk: "#07422e",
      hashtag: "#DIDPEBatch1 #DutaInovasiDigitalPapuaEmas #DDPEBatch1 #PapuaEmasDigital #PemudaPapuaInovatif"
    }
  };

  function normalizeTrack(raw) {
    var value = String(raw || "").trim().toLowerCase();
    return value === "didpe" ? "didpe" : "dldpe";
  }

  function detectInAppBrowser(userAgent) {
    var ua = String(userAgent !== undefined ? userAgent : (typeof navigator !== "undefined" ? navigator.userAgent : ""));
    if (!ua) return { isInApp: false, appName: "" };
    if (/Instagram/i.test(ua)) return { isInApp: true, appName: "Instagram" };
    if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)) return { isInApp: true, appName: "Facebook" };
    if (/TikTok|musical_ly|BytedanceWebview|ByteLocale|TTWebView/i.test(ua)) return { isInApp: true, appName: "TikTok" };
    if (/Line\//i.test(ua)) return { isInApp: true, appName: "LINE" };
    if (/WhatsApp/i.test(ua)) return { isInApp: true, appName: "WhatsApp" };
    if (/; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/\d+\.\d+\s+Chrome\//i.test(ua))) {
      return { isInApp: true, appName: "Browser Dalam Aplikasi" };
    }
    return { isInApp: false, appName: "" };
  }

  function buildCaption(trackKey, candidateName) {
    var key = normalizeTrack(trackKey);
    var track = TRACKS[key];
    var nameLine = candidateName && String(candidateName).trim()
      ? "Halo! Saya " + String(candidateName).trim() + ", "
      : "Halo! Saya ";
    var roleName = key === "didpe"
      ? "Duta Inovasi Digital Papua Emas (DIDPE) Batch 1"
      : "Duta Literasi Digital Papua Emas (DLDPE) Batch 1";
    var focusText = key === "didpe"
      ? "siap menghadirkan ide kreatif, solusi teknologi, dan inovasi digital nyata dari Papua untuk Indonesia."
      : "siap menggerakkan literasi digital yang cerdas, aman, dan berdampak bagi pemuda di seluruh Tanah Papua.";
    return [
      nameLine + "siap bergabung sebagai calon " + roleName + ".",
      "",
      "Sebagai bagian dari Angkatan Pertama (Batch 1), saya " + focusText,
      "",
      "Ayo pelajar SMP/SMA/SMK, mahasiswa, & pemuda seluruh Papua (usia 15+ tahun), daftar sekarang di www.ddpe.my.id sebelum 25 Januari 2027! Gass!!🔥",
      "",
      "Follow & tag: @ddpe.id @dldpe.id @didpe.id",
      track.hashtag
    ].join("\n");
  }

  function buildHelpWaUrl(trackKey, hasExplicitTrack) {
    var key = normalizeTrack(trackKey);
    var track = TRACKS[key];
    var pilarNote = hasExplicitTrack !== false && track
      ? " (" + track.code + " — " + track.title + ")"
      : "";
    var text = "Halo MinDDPE! Saya kesulitan menyimpan Twibbon Duta Batch 1" + pilarNote + " di HP. Ini foto saya untuk dibantu pasangkan ya.";
    return "https://wa.me/" + MINDDPE_WA_NUMBER + "?text=" + encodeURIComponent(text);
  }

  function copyTextSafely(text) {
    var str = String(text || "");
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(str).then(function () { return true; }).catch(function () {
        return legacyCopyText(str);
      });
    }
    return Promise.resolve(legacyCopyText(str));
  }

  function legacyCopyText(str) {
    try {
      var ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.left = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (typeof ta.setSelectionRange === "function") ta.setSelectionRange(0, str.length);
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_err) {
      return false;
    }
  }

  function readJpegExifOrientation(arrayBuffer) {
    try {
      var view = new DataView(arrayBuffer);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return 1;
      var offset = 2;
      while (offset + 4 <= view.byteLength) {
        var marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xFFE1) {
          if (offset + 10 > view.byteLength) return 1;
          if (view.getUint32(offset + 2, false) !== 0x45786966) return 1;
          var little = view.getUint16(offset + 8, false) === 0x4949;
          var tiffStart = offset + 8;
          var ifdOffset = view.getUint32(tiffStart + 4, little);
          var dirStart = tiffStart + ifdOffset;
          if (dirStart + 2 > view.byteLength) return 1;
          var tags = view.getUint16(dirStart, little);
          for (var i = 0; i < tags; i += 1) {
            var entry = dirStart + 2 + i * 12;
            if (entry + 10 > view.byteLength) break;
            if (view.getUint16(entry, little) === 0x0112) {
              return view.getUint16(entry + 8, little);
            }
          }
          return 1;
        } else if ((marker & 0xFF00) !== 0xFF00) {
          break;
        } else {
          var size = view.getUint16(offset, false);
          if (size < 2) break;
          offset += size;
        }
      }
    } catch (_err) {}
    return 1;
  }

  function drawNormalizedToCanvas(source, width, height, orientation) {
    var swap = orientation >= 5 && orientation <= 8;
    var srcW = swap ? height : width;
    var srcH = swap ? width : height;
    var scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(srcW, srcH, 1));
    var outW = Math.max(1, Math.round(srcW * scale));
    var outH = Math.max(1, Math.round(srcH * scale));
    var drawW = Math.max(1, Math.round(width * scale));
    var drawH = Math.max(1, Math.round(height * scale));

    var offscreen = document.createElement("canvas");
    offscreen.width = outW;
    offscreen.height = outH;
    var octx = offscreen.getContext("2d");

    switch (orientation) {
      case 2: octx.transform(-1, 0, 0, 1, outW, 0); break;
      case 3: octx.transform(-1, 0, 0, -1, outW, outH); break;
      case 4: octx.transform(1, 0, 0, -1, 0, outH); break;
      case 5: octx.transform(0, 1, 1, 0, 0, 0); break;
      case 6: octx.transform(0, 1, -1, 0, outW, 0); break;
      case 7: octx.transform(0, -1, -1, 0, outW, outH); break;
      case 8: octx.transform(0, -1, 1, 0, 0, outH); break;
      default: break;
    }
    octx.drawImage(source, 0, 0, drawW, drawH);
    return offscreen;
  }

  async function decodePhotoFile(file) {
    if (!file) throw new Error("no_file");
    // Utamakan createImageBitmap dengan imageOrientation: 'from-image' agar foto selfie HP tidak miring.
    if (typeof createImageBitmap === "function") {
      try {
        var bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        var normalized = drawNormalizedToCanvas(bitmap, bitmap.width, bitmap.height, 1);
        if (typeof bitmap.close === "function") bitmap.close();
        return normalized;
      } catch (_err) {
        // Fallback ke Image + pembaca EXIF manual
      }
    }

    var orientation = 1;
    try {
      if (typeof file.arrayBuffer === "function") {
        orientation = readJpegExifOrientation(await file.arrayBuffer());
      }
    } catch (_err) {}

    return new Promise(function (resolve, reject) {
      var objectUrl = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width || 1;
          var h = img.naturalHeight || img.height || 1;
          var out = drawNormalizedToCanvas(img, w, h, orientation);
          URL.revokeObjectURL(objectUrl);
          resolve(out);
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("decode_failed"));
      };
      img.src = objectUrl;
    });
  }

  function loadFrameImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function canSharePngFiles() {
    try {
      if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof File !== "function") {
        return false;
      }
      if (typeof navigator.canShare === "function") {
        var probe = new File([new Uint8Array([137, 80, 78, 71])], "probe.png", { type: "image/png" });
        return Boolean(navigator.canShare({ files: [probe] }));
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  function createEngine(options) {
    var root = options && options.root;
    if (!root) return null;

    var canvas = options.canvas || root.querySelector("[data-tw-canvas]");
    if (!canvas) return null;
    var ctx = canvas.getContext("2d");
    canvas.width = SIZE;
    canvas.height = SIZE;

    var elInAppBanner = options.inAppBanner || root.querySelector("[data-tw-inapp-banner]");
    var elInAppCopyBtn = options.inAppCopyBtn || root.querySelector("[data-tw-inapp-copy]");
    var elPhotoInput = options.photoInput || root.querySelector("[data-tw-photo-input]");
    var elPhotoLabel = options.photoLabel || root.querySelector("[data-tw-photo-label]");
    var elZoomSlider = options.zoomSlider || root.querySelector("[data-tw-zoom]");
    var elResetBtn = options.resetBtn || root.querySelector("[data-tw-reset]");
    var elShareBtn = options.shareBtn || root.querySelector("[data-tw-share]");
    var elDownloadBtn = options.downloadBtn || root.querySelector("[data-tw-download]");
    var elDownloadHint = options.downloadHint || root.querySelector("[data-tw-download-hint]");
    var elStatus = options.statusEl || root.querySelector("[data-tw-status]");
    var elResultWrap = options.resultWrap || root.querySelector("[data-tw-result-wrap]");
    var elResultImg = options.resultImg || root.querySelector("[data-tw-result-img]");
    var elCaptionBox = options.captionBox || root.querySelector("[data-tw-caption-box]");
    var elCopyCaptionBtn = options.copyCaptionBtn || root.querySelector("[data-tw-copy-caption]");
    var elManualCopyWrap = options.manualCopyWrap || root.querySelector("[data-tw-manual-copy]");
    var elManualCopyText = options.manualCopyText || root.querySelector("[data-tw-manual-copy-text]");
    var elHelpLink = options.helpLink || root.querySelector("[data-tw-help-link]");

    var state = {
      trackKey: normalizeTrack(options.track),
      hasExplicitTrack: options.track === "dldpe" || options.track === "didpe",
      candidateName: String(options.candidateName || ""),
      photo: null,
      frameImg: null,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      activePointers: new Map(),
      dragStartX: 0,
      dragStartY: 0,
      origX: 0,
      origY: 0,
      pinchStartDist: 0,
      pinchStartZoom: 1,
      snapshotTimer: null
    };

    function setStatus(msg, isError) {
      if (!elStatus) return;
      elStatus.textContent = msg || "";
      elStatus.dataset.state = isError ? "error" : (msg ? "ok" : "");
      elStatus.hidden = !msg;
    }

    function syncCaptionAndHelp() {
      var caption = buildCaption(state.trackKey, state.candidateName);
      if (elCaptionBox) elCaptionBox.textContent = caption;
      if (elManualCopyText) elManualCopyText.value = caption;
      if (elHelpLink) elHelpLink.href = buildHelpWaUrl(state.trackKey, state.hasExplicitTrack);
    }

    function setupInAppBanner() {
      if (!elInAppBanner) return;
      var info = detectInAppBrowser();
      elInAppBanner.hidden = !info.isInApp;
      if (elInAppCopyBtn && !elInAppCopyBtn.dataset.twBound) {
        elInAppCopyBtn.dataset.twBound = "1";
        elInAppCopyBtn.addEventListener("click", async function () {
          var copied = await copyTextSafely(window.location.href);
          var prev = elInAppCopyBtn.textContent;
          if (copied) {
            elInAppCopyBtn.textContent = "Link tersalin!";
            setTimeout(function () { elInAppCopyBtn.textContent = prev; }, 2200);
          } else {
            window.prompt("Salin link halaman ini lalu buka di Chrome / Safari:", window.location.href);
          }
        });
      }
    }

    function updateLongPressPreview() {
      if (!elResultWrap || !elResultImg) return;
      if (!state.photo) {
        elResultWrap.hidden = true;
        return;
      }
      try {
        var dataUrl = canvas.toDataURL("image/png");
        elResultImg.src = dataUrl;
        elResultImg.alt = "Hasil Twibbon " + TRACKS[state.trackKey].code + " Batch 1 siap simpan";
        elResultWrap.hidden = false;
      } catch (_err) {
        // Jika canvas gagal ekspor, beri tahu secara jujur
        setStatus("Gagal menyiapkan pratinjau simpan gambar. Coba pilih ulang fotomu atau minta bantu MinDDPE.", true);
      }
    }

    function scheduleLongPressPreview() {
      if (state.snapshotTimer) clearTimeout(state.snapshotTimer);
      state.snapshotTimer = setTimeout(updateLongPressPreview, 130);
    }

    function render(immediatePreview) {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      ctx.clearRect(0, 0, SIZE, SIZE);

      // 1. Clean base fill behind transparent cutout
      ctx.fillStyle = track.placeholderBg;
      ctx.fillRect(0, 0, SIZE, SIZE);

      // 2. User portrait layer (centered in official Polaroid window)
      var cx = 505;
      var cy = 535;
      var targetBox = 720;

      if (state.photo) {
        var iw = state.photo.naturalWidth || state.photo.width;
        var ih = state.photo.naturalHeight || state.photo.height;
        var baseScale = Math.max(targetBox / iw, targetBox / ih);
        var drawW = iw * baseScale * state.zoom;
        var drawH = ih * baseScale * state.zoom;
        ctx.drawImage(
          state.photo,
          cx - drawW / 2 + state.offsetX,
          cy - drawH / 2 + state.offsetY,
          drawW,
          drawH
        );
      } else {
        ctx.save();
        ctx.fillStyle = track.placeholderInk;
        ctx.globalAlpha = 0.12;
        ctx.beginPath();
        ctx.arc(cx, cy - 54, 70, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy + 135, 138, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.font = "700 30px 'DM Sans', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Pilih Foto Terbaikmu", cx, cy + 28);
        ctx.globalAlpha = 0.65;
        ctx.font = "500 21px 'DM Sans', system-ui, sans-serif";
        ctx.fillText("Geser & perbesar langsung di bingkai", cx, cy + 64);
        ctx.restore();
      }

      // 3. Official transparent Papua Scrapbook Twibbon Overlay PNG
      if (state.frameImg) {
        ctx.drawImage(state.frameImg, 0, 0, SIZE, SIZE);
      }

      if (state.photo) {
        if (immediatePreview) updateLongPressPreview();
        else scheduleLongPressPreview();
      }
    }

    async function loadFrame() {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      state.frameImg = await loadFrameImage(track.frameUrl);
      render(true);
    }

    function exportPng() {
      var fileName = "Twibbon-" + state.trackKey.toUpperCase() + "-Batch-1-DDPE.png";
      return new Promise(function (resolve, reject) {
        try {
          if (typeof canvas.toBlob === "function") {
            canvas.toBlob(function (blob) {
              if (blob) {
                resolve({ blob: blob, dataUrl: "", fileName: fileName });
              } else {
                try {
                  var url = canvas.toDataURL("image/png");
                  resolve({ blob: null, dataUrl: url, fileName: fileName });
                } catch (err) {
                  reject(err);
                }
              }
            }, "image/png");
          } else {
            var fallbackUrl = canvas.toDataURL("image/png");
            resolve({ blob: null, dataUrl: fallbackUrl, fileName: fileName });
          }
        } catch (err) {
          reject(err);
        }
      });
    }

    async function handleWebShare() {
      if (!state.photo) {
        setStatus("Pilih foto terbaikmu terlebih dahulu sebelum menyimpan Twibbon.", true);
        return;
      }
      setStatus("Menyiapkan gambar untuk dibagikan / disimpan ke Galeri…", false);
      try {
        var exported = await exportPng();
        var blob = exported.blob;
        if (!blob && exported.dataUrl) {
          var res = await fetch(exported.dataUrl);
          blob = await res.blob();
        }
        if (!blob) throw new Error("blob_unavailable");
        var file = new File([blob], exported.fileName, { type: "image/png" });
        await navigator.share({
          files: [file],
          title: "Twibbon " + TRACKS[state.trackKey].code + " Batch 1 DDPE",
          text: "Siap bergabung di " + TRACKS[state.trackKey].title + " Batch 1!"
        });
        setStatus("Berhasil membuka menu Simpan / Bagikan!", false);
      } catch (err) {
        if (err && err.name === "AbortError") {
          setStatus("", false);
          return;
        }
        setStatus("Menu bagikan belum didukung di browser ini. Gunakan tombol Unduh PNG atau tekan tahan gambar hasil di bawah.", true);
      }
    }

    async function handleDownloadPng() {
      if (!state.photo) {
        setStatus("Pilih foto terbaikmu terlebih dahulu sebelum mengunduh Twibbon.", true);
        return;
      }
      setStatus("Menyiapkan file PNG HD…", false);
      try {
        var exported = await exportPng();
        var link = document.createElement("a");
        link.download = exported.fileName;
        var revokeLater = "";
        if (exported.blob) {
          revokeLater = URL.createObjectURL(exported.blob);
          link.href = revokeLater;
        } else {
          link.href = exported.dataUrl;
        }
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (revokeLater) {
          setTimeout(function () {
            try { URL.revokeObjectURL(revokeLater); } catch (_err) {}
          }, 10000);
        }
        if (elDownloadHint) elDownloadHint.hidden = false;
        updateLongPressPreview();
        setStatus("Twibbon PNG berhasil diproses! Cek folder Unduhan atau simpan lewat gambar hasil di bawah.", false);
      } catch (_err) {
        updateLongPressPreview();
        setStatus("Tombol unduh dibatasi browser HP ini. Tekan tahan gambar hasil Twibbon di bawah lalu pilih Simpan / Download Gambar.", true);
      }
    }

    // Pointer drag + 2-finger pinch-to-zoom
    function getCanvasPoint(evt) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (evt.clientX - rect.left) * (SIZE / rect.width),
        y: (evt.clientY - rect.top) * (SIZE / rect.height)
      };
    }

    function pointerDistance() {
      var pts = Array.from(state.activePointers.values());
      if (pts.length < 2) return 0;
      var dx = pts[0].x - pts[1].x;
      var dy = pts[0].y - pts[1].y;
      return Math.hypot(dx, dy);
    }

    canvas.addEventListener("pointerdown", function (evt) {
      if (!state.photo) return;
      var pt = getCanvasPoint(evt);
      state.activePointers.set(evt.pointerId, pt);
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(evt.pointerId); } catch (_err) {}
      }
      if (state.activePointers.size === 1) {
        state.dragStartX = pt.x;
        state.dragStartY = pt.y;
        state.origX = state.offsetX;
        state.origY = state.offsetY;
      } else if (state.activePointers.size === 2) {
        state.pinchStartDist = pointerDistance();
        state.pinchStartZoom = state.zoom;
      }
    });

    canvas.addEventListener("pointermove", function (evt) {
      if (!state.photo || !state.activePointers.has(evt.pointerId)) return;
      var pt = getCanvasPoint(evt);
      state.activePointers.set(evt.pointerId, pt);
      if (state.activePointers.size === 2 && state.pinchStartDist > 0) {
        var dist = pointerDistance();
        var nextZoom = Math.max(0.6, Math.min(2.6, state.pinchStartZoom * (dist / state.pinchStartDist)));
        state.zoom = nextZoom;
        if (elZoomSlider) elZoomSlider.value = String(nextZoom.toFixed(2));
        render(false);
      } else if (state.activePointers.size === 1) {
        state.offsetX = state.origX + (pt.x - state.dragStartX);
        state.offsetY = state.origY + (pt.y - state.dragStartY);
        render(false);
      }
    });

    function releasePointer(evt) {
      if (!state.activePointers.has(evt.pointerId)) return;
      state.activePointers.delete(evt.pointerId);
      if (state.activePointers.size === 1) {
        var remaining = Array.from(state.activePointers.values())[0];
        state.dragStartX = remaining.x;
        state.dragStartY = remaining.y;
        state.origX = state.offsetX;
        state.origY = state.offsetY;
      }
      if (state.photo && state.activePointers.size === 0) {
        updateLongPressPreview();
      }
    }
    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);

    // Wire UI controls
    function notifyBeforePick() {
      if (typeof options.onBeforePickPhoto === "function") {
        try { options.onBeforePickPhoto(); } catch (_err) {}
      }
    }

    if (elPhotoLabel && !elPhotoLabel.dataset.twBound) {
      elPhotoLabel.dataset.twBound = "1";
      elPhotoLabel.addEventListener("pointerdown", notifyBeforePick);
      elPhotoLabel.addEventListener("click", notifyBeforePick);
    }

    if (elPhotoInput && !elPhotoInput.dataset.twBound) {
      elPhotoInput.dataset.twBound = "1";
      elPhotoInput.addEventListener("click", notifyBeforePick);
      elPhotoInput.addEventListener("change", async function () {
        var file = elPhotoInput.files && elPhotoInput.files[0];
        if (!file) return;
        setStatus("Memuat dan menyesuaikan foto…", false);
        try {
          var normalized = await decodePhotoFile(file);
          state.photo = normalized;
          state.zoom = 1;
          state.offsetX = 0;
          state.offsetY = 0;
          if (elZoomSlider) elZoomSlider.value = "1";
          if (elDownloadHint) elDownloadHint.hidden = true;
          render(true);
          setStatus("Foto terpasang! Geser/zoom bila perlu, lalu simpan Twibbon lewat tombol atau tekan tahan gambar hasil di bawah.", false);
        } catch (_err) {
          setStatus("Gagal membaca file foto ini. Coba pilih foto JPG/PNG lain dari Galeri.", true);
        }
      });
    }

    if (elZoomSlider && !elZoomSlider.dataset.twBound) {
      elZoomSlider.dataset.twBound = "1";
      elZoomSlider.addEventListener("input", function () {
        state.zoom = Math.max(0.6, Math.min(2.6, Number(elZoomSlider.value) || 1));
        render(false);
      });
      elZoomSlider.addEventListener("change", function () {
        if (state.photo) updateLongPressPreview();
      });
    }

    if (elResetBtn && !elResetBtn.dataset.twBound) {
      elResetBtn.dataset.twBound = "1";
      elResetBtn.addEventListener("click", function () {
        state.zoom = 1;
        state.offsetX = 0;
        state.offsetY = 0;
        if (elZoomSlider) elZoomSlider.value = "1";
        render(true);
      });
    }

    if (elShareBtn) {
      elShareBtn.hidden = !canSharePngFiles();
      if (!elShareBtn.dataset.twBound) {
        elShareBtn.dataset.twBound = "1";
        elShareBtn.addEventListener("click", handleWebShare);
      }
    }

    if (elDownloadBtn && !elDownloadBtn.dataset.twBound) {
      elDownloadBtn.dataset.twBound = "1";
      elDownloadBtn.addEventListener("click", handleDownloadPng);
    }

    if (elCopyCaptionBtn && !elCopyCaptionBtn.dataset.twBound) {
      elCopyCaptionBtn.dataset.twBound = "1";
      elCopyCaptionBtn.addEventListener("click", async function () {
        var text = buildCaption(state.trackKey, state.candidateName);
        var ok = await copyTextSafely(text);
        var prev = elCopyCaptionBtn.textContent;
        if (ok) {
          elCopyCaptionBtn.textContent = "✅ Caption tersalin!";
          if (elManualCopyWrap) elManualCopyWrap.hidden = true;
          setTimeout(function () { elCopyCaptionBtn.textContent = prev; }, 2200);
        } else if (elManualCopyWrap && elManualCopyText) {
          elManualCopyText.value = text;
          elManualCopyWrap.hidden = false;
          elManualCopyText.focus();
          elManualCopyText.select();
        } else {
          window.prompt("Salin caption resmi berikut untuk Instagram:", text);
        }
      });
    }

    setupInAppBanner();
    syncCaptionAndHelp();
    loadFrame();

    return {
      setTrack: function (trackKey, explicit) {
        state.trackKey = normalizeTrack(trackKey);
        if (explicit !== undefined) state.hasExplicitTrack = Boolean(explicit);
        else state.hasExplicitTrack = trackKey === "dldpe" || trackKey === "didpe";
        syncCaptionAndHelp();
        loadFrame();
      },
      setCandidateName: function (name) {
        state.candidateName = String(name || "");
        syncCaptionAndHelp();
      },
      getTrack: function () { return state.trackKey; },
      getCaption: function () { return buildCaption(state.trackKey, state.candidateName); },
      hasPhoto: function () { return Boolean(state.photo); },
      download: handleDownloadPng,
      share: handleWebShare
    };
  }

  var api = {
    TRACKS: TRACKS,
    MINDDPE_WA_NUMBER: MINDDPE_WA_NUMBER,
    normalizeTrack: normalizeTrack,
    detectInAppBrowser: detectInAppBrowser,
    buildCaption: buildCaption,
    buildHelpWaUrl: buildHelpWaUrl,
    copyTextSafely: copyTextSafely,
    canSharePngFiles: canSharePngFiles,
    create: createEngine
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.DDPETwibbonEngine = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
