(function () {
  "use strict";

  var root = document.getElementById("twibbon-standalone-root");
  if (!root || !window.DDPETwibbonEngine) return;

  var params = new URLSearchParams(window.location.search);
  var rawPilar = (params.get("pilar") || params.get("track") || "").trim().toLowerCase();
  var initialPilar = rawPilar === "didpe" ? "didpe" : "dldpe";
  var rawNama = (params.get("nama") || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);

  var header = document.getElementById("tw-header");
  var greeting = document.getElementById("tw-greeting");
  var registerLink = document.getElementById("tw-register-link");
  var toggleButtons = Array.from(document.querySelectorAll(".tw-toggle-btn[data-pilar]"));

  if (greeting && rawNama) {
    greeting.textContent = "Halo, " + rawNama + "! Silakan pasang fotomu pada bingkai Twibbon resmi Batch 1 di bawah ini.";
    greeting.hidden = false;
  }

  var engine = window.DDPETwibbonEngine.create({
    root: root,
    track: initialPilar,
    candidateName: rawNama
  });

  function applyPilarUi(pilar, updateUrl) {
    var key = pilar === "didpe" ? "didpe" : "dldpe";
    if (header) header.classList.toggle("tw-standalone-header--didpe", key === "didpe");
    toggleButtons.forEach(function (btn) {
      var active = btn.dataset.pilar === key;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (registerLink) {
      registerLink.href = "daftar.html?track=" + encodeURIComponent(key);
    }
    if (updateUrl && window.history && typeof window.history.replaceState === "function") {
      var nextParams = new URLSearchParams(window.location.search);
      nextParams.set("pilar", key);
      nextParams.delete("track");
      var qs = nextParams.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
    }
  }

  toggleButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = btn.dataset.pilar === "didpe" ? "didpe" : "dldpe";
      applyPilarUi(next, true);
      if (engine) engine.setTrack(next, true);
    });
  });

  applyPilarUi(initialPilar, false);
})();
