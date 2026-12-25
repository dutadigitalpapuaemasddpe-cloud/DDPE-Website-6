(function () {
  "use strict";

  var SIZE = 1080;

  var TRACKS = {
    dldpe: {
      code: "DLDPE",
      title: "DUTA LITERASI DIGITAL",
      subtitle: "PAPUA EMAS · BATCH 1",
      pillTop: "I'M READY! · ANGKATAN PERTAMA",
      tagline: "Cerdas Bermedia · Kritis Berinformasi · Aman Berdigital",
      logoPath: "assets/logo-pilar1-literasi.jpg",
      bgStops: ["#1a0734", "#4c1d95", "#7c3aed", "#c026d3"],
      ringStops: ["#fde68a", "#f59e0b", "#d946ef", "#a855f7"],
      accent: "#f59e0b",
      accentSoft: "#fde68a",
      chipBg: "rgba(251, 191, 36, 0.22)",
      hashtag: "#DLDPEBatch1 #DutaLiterasiDigitalPapuaEmas #DDPEBatch1 #PapuaEmasDigital #PemudaPapuaBerkarya"
    },
    didpe: {
      code: "DIDPE",
      title: "DUTA INOVASI DIGITAL",
      subtitle: "PAPUA EMAS · BATCH 1",
      pillTop: "READY TO INNOVATE! · ANGKATAN PERTAMA",
      tagline: "Kreatif Berkarya · Solutif Berteknologi · Inovasi Dari Papua",
      logoPath: "assets/logo-pilar2-inovasi.jpg",
      bgStops: ["#15062c", "#3b0764", "#6d28d9", "#9333ea"],
      ringStops: ["#22d3ee", "#a855f7", "#d946ef", "#fbbf24"],
      accent: "#22d3ee",
      accentSoft: "#a5f3fc",
      chipBg: "rgba(34, 211, 238, 0.20)",
      hashtag: "#DIDPEBatch1 #DutaInovasiDigitalPapuaEmas #DDPEBatch1 #PapuaEmasDigital #PemudaPapuaInovatif"
    }
  };

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawSparkle(ctx, x, y, radius, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.quadraticCurveTo(x, y, x, y + radius);
    ctx.quadraticCurveTo(x, y, x - radius, y);
    ctx.quadraticCurveTo(x, y, x, y - radius);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function buildCaption(trackKey, candidateName) {
    var track = TRACKS[trackKey] || TRACKS.dldpe;
    var nameLine = candidateName && candidateName.trim()
      ? "Halo! Saya " + candidateName.trim() + ", "
      : "Halo! Saya ";
    var roleName = trackKey === "didpe"
      ? "Duta Inovasi Digital Papua Emas (DIDPE) Batch 1"
      : "Duta Literasi Digital Papua Emas (DLDPE) Batch 1";
    var focusText = trackKey === "didpe"
      ? "siap menghadirkan ide kreatif, solusi teknologi, dan inovasi digital nyata dari Papua untuk Indonesia!"
      : "siap menggerakkan literasi digital yang cerdas, aman, dan berdampak bagi pemuda di seluruh Tanah Papua!";
    return [
      nameLine + "siap bergabung sebagai calon " + roleName + "! 💜✨",
      "",
      "Sebagai bagian dari Angkatan Pertama (Batch 1), saya " + focusText,
      "",
      "Yuk anak muda Papua (usia 14+ tahun, pelajar SMP/SMA/SMK, mahasiswa, & pemuda seluruh Papua), daftar sekarang di www.ddpe.my.id sebelum 25 Januari 2027!",
      "",
      "Follow & tag: @ddpe.id @dldpe.id @didpe.id",
      track.hashtag
    ].join("\n");
  }

  function createStudio(options) {
    var canvas = options.canvas;
    if (!canvas) return null;
    var ctx = canvas.getContext("2d");
    canvas.width = SIZE;
    canvas.height = SIZE;

    var state = {
      trackKey: options.track === "didpe" ? "didpe" : "dldpe",
      photo: null,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      candidateName: "",
      ddpeLogo: null,
      pillarLogo: null,
      dragging: false,
      dragStartX: 0,
      dragStartY: 0,
      origX: 0,
      origY: 0
    };

    async function loadAssets() {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      var results = await Promise.all([
        loadImage("assets/ddpe_logo_web.png"),
        loadImage(track.logoPath)
      ]);
      state.ddpeLogo = results[0];
      state.pillarLogo = results[1];
      render();
    }

    function drawPlaceholder(cx, cy, r) {
      var phGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      phGrad.addColorStop(0, "#3b0764");
      phGrad.addColorStop(0.5, "#581c87");
      phGrad.addColorStop(1, "#2e1065");
      ctx.fillStyle = phGrad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      // Subtle silhouette + instruction
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath();
      ctx.arc(cx, cy - 65, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + 165, 165, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde68a";
      ctx.font = "700 32px 'DM Sans', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("UNGGAH FOTO TERBAIKMU", cx, cy + 25);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "500 22px 'DM Sans', system-ui, sans-serif";
      ctx.fillText("Klik 'Pilih Foto' lalu geser & zoom", cx, cy + 62);
    }

    function render() {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      ctx.clearRect(0, 0, SIZE, SIZE);

      // 1. Rich Gen Z Purple Gradient Background
      var bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      bg.addColorStop(0, track.bgStops[0]);
      bg.addColorStop(0.42, track.bgStops[1]);
      bg.addColorStop(0.76, track.bgStops[2]);
      bg.addColorStop(1, track.bgStops[3]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, SIZE, SIZE);

      // Ambient Glow Orbs
      var orb1 = ctx.createRadialGradient(140, 180, 20, 140, 180, 380);
      orb1.addColorStop(0, "rgba(217, 70, 239, 0.42)");
      orb1.addColorStop(1, "rgba(217, 70, 239, 0)");
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, SIZE, SIZE);

      var orb2 = ctx.createRadialGradient(930, 820, 20, 930, 820, 420);
      orb2.addColorStop(0, state.trackKey === "didpe" ? "rgba(34, 211, 238, 0.34)" : "rgba(251, 191, 36, 0.30)");
      orb2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, SIZE, SIZE);

      // Subtle Cyber Grid Pattern
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
      ctx.lineWidth = 1.5;
      for (var gx = 0; gx <= SIZE; gx += 72) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, SIZE); ctx.stroke();
      }
      for (var gy = 0; gy <= SIZE; gy += 72) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(SIZE, gy); ctx.stroke();
      }
      ctx.restore();

      // Diagonal Gen Z Ribbon Accents
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.translate(SIZE / 2, SIZE / 2);
      ctx.rotate(-0.22);
      ctx.fillRect(-700, -470, 1400, 90);
      ctx.fillRect(-700, 350, 1400, 110);
      ctx.restore();

      // 2. Central Circular Photo Frame with Neon-Gold Gradient Ring
      var cx = SIZE / 2;
      var cy = 486;
      var radius = 326;

      // Outer dashed orbital ring
      ctx.save();
      ctx.strokeStyle = "rgba(253, 230, 138, 0.42)";
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Glowing multi-stop frame ring
      var ringGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      ringGrad.addColorStop(0, track.ringStops[0]);
      ringGrad.addColorStop(0.35, track.ringStops[1]);
      ringGrad.addColorStop(0.7, track.ringStops[2]);
      ringGrad.addColorStop(1, track.ringStops[3]);
      ctx.save();
      ctx.shadowColor = "rgba(168, 85, 247, 0.65)";
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
      ctx.fillStyle = ringGrad;
      ctx.fill();
      ctx.restore();

      // Clip inside circle for user's photo
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (state.photo) {
        var iw = state.photo.naturalWidth || state.photo.width;
        var ih = state.photo.naturalHeight || state.photo.height;
        var baseScale = Math.max((radius * 2) / iw, (radius * 2) / ih);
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
        drawPlaceholder(cx, cy, radius);
      }
      ctx.restore();

      // Sparkle Stars
      drawSparkle(ctx, 132, 232, 24, "#fde68a");
      drawSparkle(ctx, 945, 255, 28, track.accentSoft);
      drawSparkle(ctx, 908, 665, 20, "#f0abfc");
      drawSparkle(ctx, 156, 705, 18, "#fde68a");

      // 3. Top Branding Bar (DDPE + Pillar Logos + Batch 1 Pill)
      roundRectPath(ctx, 48, 44, 240, 86, 43);
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.fill();

      if (state.ddpeLogo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(98, 87, 32, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(state.ddpeLogo, 66, 55, 64, 64);
        ctx.restore();
      }
      if (state.pillarLogo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(172, 87, 32, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(state.pillarLogo, 140, 55, 64, 64);
        ctx.restore();
      }
      ctx.fillStyle = "#2e1065";
      ctx.font = "800 22px 'DM Sans', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(track.code, 212, 95);

      // Top-Right Gen Z Sticker Pill
      roundRectPath(ctx, 448, 52, 584, 68, 34);
      ctx.fillStyle = "rgba(30, 11, 54, 0.72)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = track.accentSoft;
      ctx.stroke();

      ctx.fillStyle = track.accentSoft;
      ctx.font = "800 24px 'DM Sans', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("✦  " + track.pillTop + "  ✦", 740, 95);

      // Floating Gen Z Badge at right edge of photo
      ctx.save();
      ctx.translate(874, 344);
      ctx.rotate(0.11);
      roundRectPath(ctx, -118, -32, 236, 64, 32);
      ctx.fillStyle = track.accent;
      ctx.fill();
      ctx.fillStyle = "#1a0734";
      ctx.font = "900 24px 'DM Sans', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("BATCH 1 · 2027", 0, 9);
      ctx.restore();

      // Optional Candidate Name Pill above Bottom Card
      if (state.candidateName && state.candidateName.trim()) {
        var displayName = state.candidateName.trim().slice(0, 28).toUpperCase();
        ctx.font = "800 26px 'DM Sans', system-ui, sans-serif";
        var textW = Math.min(620, Math.max(260, ctx.measureText(displayName).width + 68));
        roundRectPath(ctx, cx - textW / 2, 764, textW, 54, 27);
        ctx.fillStyle = "#fde68a";
        ctx.fill();
        ctx.fillStyle = "#1e0b36";
        ctx.textAlign = "center";
        ctx.fillText(displayName, cx, 800);
      }

      // 4. Sleek Frosted Dark-Purple Bottom Card
      roundRectPath(ctx, 48, 834, SIZE - 96, 198, 34);
      var cardGrad = ctx.createLinearGradient(48, 834, SIZE - 48, 1032);
      cardGrad.addColorStop(0, "rgba(22, 7, 46, 0.94)");
      cardGrad.addColorStop(1, "rgba(59, 16, 118, 0.92)");
      ctx.fillStyle = cardGrad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "rgba(233, 213, 255, 0.42)";
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#fde68a";
      ctx.font = "800 21px 'DM Sans', system-ui, sans-serif";
      ctx.fillText("CALON " + track.title + " " + track.subtitle, cx, 884);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 40px 'DM Sans', system-ui, sans-serif";
      ctx.fillText(track.title, cx, 938);

      ctx.fillStyle = "rgba(233, 213, 255, 0.95)";
      ctx.font = "600 21px 'DM Sans', system-ui, sans-serif";
      ctx.fillText(track.tagline, cx, 976);

      ctx.fillStyle = track.accentSoft;
      ctx.font = "700 20px 'DM Sans', system-ui, sans-serif";
      ctx.fillText("@ddpe.id   ·   @dldpe.id   ·   @didpe.id   ·   ddpe.my.id", cx, 1012);
    }

    // Pointer Drag to Reposition Photo
    function getCanvasPoint(evt) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (evt.clientX - rect.left) * (SIZE / rect.width),
        y: (evt.clientY - rect.top) * (SIZE / rect.height)
      };
    }

    canvas.addEventListener("pointerdown", function (evt) {
      if (!state.photo) return;
      state.dragging = true;
      var pt = getCanvasPoint(evt);
      state.dragStartX = pt.x;
      state.dragStartY = pt.y;
      state.origX = state.offsetX;
      state.origY = state.offsetY;
      if (canvas.setPointerCapture) canvas.setPointerCapture(evt.pointerId);
    });

    canvas.addEventListener("pointermove", function (evt) {
      if (!state.dragging) return;
      var pt = getCanvasPoint(evt);
      state.offsetX = state.origX + (pt.x - state.dragStartX);
      state.offsetY = state.origY + (pt.y - state.dragStartY);
      render();
    });

    function endDrag() { state.dragging = false; }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    loadAssets();

    return {
      setTrack: function (trackKey) {
        state.trackKey = trackKey === "didpe" ? "didpe" : "dldpe";
        loadAssets();
      },
      setPhotoFile: function (file) {
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (e) {
          var img = new Image();
          img.onload = function () {
            state.photo = img;
            state.zoom = 1;
            state.offsetX = 0;
            state.offsetY = 0;
            render();
            if (options.onZoomSync) options.onZoomSync(1);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      },
      setZoom: function (val) {
        state.zoom = Math.max(0.6, Math.min(2.6, Number(val) || 1));
        render();
      },
      resetPosition: function () {
        state.zoom = 1;
        state.offsetX = 0;
        state.offsetY = 0;
        render();
        if (options.onZoomSync) options.onZoomSync(1);
      },
      setCandidateName: function (name) {
        state.candidateName = String(name || "");
        render();
      },
      download: function () {
        var link = document.createElement("a");
        link.download = "Twibbon-" + state.trackKey.toUpperCase() + "-Batch-1-DDPE.png";
        link.href = canvas.toDataURL("image/png");
        link.click();
      },
      getCaption: function () {
        return buildCaption(state.trackKey, state.candidateName);
      },
      hasPhoto: function () {
        return Boolean(state.photo);
      }
    };
  }

  window.DDPETwibbonStudio = {
    create: createStudio,
    buildCaption: buildCaption
  };
})();
