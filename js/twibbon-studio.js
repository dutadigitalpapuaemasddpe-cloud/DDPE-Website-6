(function () {
  "use strict";

  var SIZE = 1080;

  var TRACKS = {
    dldpe: {
      code: "DLDPE",
      title: "Duta Literasi Digital Papua Emas",
      frameUrl: "assets/batch1/twibbon-dldpe-batch1.png",
      placeholderBg: "#f5f0ff",
      placeholderInk: "#2d1057",
      hashtag: "#DLDPEBatch1 #DutaLiterasiDigitalPapuaEmas #DDPEBatch1 #PapuaEmasDigital #PemudaPapuaBerkarya"
    },
    didpe: {
      code: "DIDPE",
      title: "Duta Inovasi Digital Papua Emas",
      frameUrl: "assets/batch1/twibbon-didpe-batch1.png",
      placeholderBg: "#eefaf4",
      placeholderInk: "#07422e",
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

  function buildCaption(trackKey, candidateName) {
    var track = TRACKS[trackKey] || TRACKS.dldpe;
    var nameLine = candidateName && candidateName.trim()
      ? "Halo! Saya " + candidateName.trim() + ", "
      : "Halo! Saya ";
    var roleName = trackKey === "didpe"
      ? "Duta Inovasi Digital Papua Emas (DIDPE) Batch 1"
      : "Duta Literasi Digital Papua Emas (DLDPE) Batch 1";
    var focusText = trackKey === "didpe"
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

  function createStudio(options) {
    var canvas = options.canvas;
    if (!canvas) return null;
    var ctx = canvas.getContext("2d");
    canvas.width = SIZE;
    canvas.height = SIZE;

    var state = {
      trackKey: options.track === "didpe" ? "didpe" : "dldpe",
      photo: null,
      frameImg: null,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      candidateName: "",
      dragging: false,
      dragStartX: 0,
      dragStartY: 0,
      origX: 0,
      origY: 0
    };

    async function loadFrame() {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      state.frameImg = await loadImage(track.frameUrl);
      render();
    }

    function render() {
      var track = TRACKS[state.trackKey] || TRACKS.dldpe;
      ctx.clearRect(0, 0, SIZE, SIZE);

      // 1. Clean base fill behind transparent Polaroid cutout
      ctx.fillStyle = track.placeholderBg;
      ctx.fillRect(0, 0, SIZE, SIZE);

      // 2. User portrait layer (drawn behind the transparent PNG Twibbon cutout)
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
        // Subtle editorial prompt inside empty Polaroid window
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
    }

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

    loadFrame();

    return {
      setTrack: function (trackKey) {
        state.trackKey = trackKey === "didpe" ? "didpe" : "dldpe";
        loadFrame();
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
