(function () {
  "use strict";

  var sections = Array.from(document.querySelectorAll("[data-opportunity]"));
  var labels = { dldpe: "Duta Literasi Digital", didpe: "Duta Inovasi Digital", volunteer: "Relawan" };
  var timers = [];

  function isPreviewMode() {
    try {
      if (typeof window === "undefined" || !window.location || typeof URLSearchParams === "undefined") return false;
      return new URLSearchParams(window.location.search).get("preview") === "batch1";
    } catch (_err) {
      return false;
    }
  }

  function clearTimers() {
    if (typeof clearInterval !== "function") return;
    while (timers.length) clearInterval(timers.pop());
  }

  function status(section, message) {
    var target = section.querySelector("[data-opportunity-result]");
    if (target) target.textContent = message;
  }

  function addLink(section, recruitment) {
    var link = document.createElement("a");
    link.className = "site-button site-button-primary site-open-recruitment";
    link.href = "daftar.html?recruitment_id=" + encodeURIComponent(recruitment.id);
    link.textContent = recruitment.title + " · Daftar";
    section.querySelector("[data-opportunity-links]").appendChild(link);
  }

  function matchPath(row, path) {
    if (path === "volunteer") return row.kind === "volunteer";
    if (row.kind !== "ambassador") return false;
    var pillar = String(row.pillar_id || "").toLowerCase();
    return path === "dldpe" ? pillar === "dldpe" : pillar === "didpe";
  }

  function renderCountdown(section, path, upcomingRow) {
    var container = section.querySelector("[data-opportunity-links]");
    if (!container || typeof document.createElement !== "function") return;

    var openTs = Date.parse(upcomingRow.opens_at);
    var openStr = new Date(openTs).toLocaleString("id-ID", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: "Asia/Jayapura"
    });
    status(section, upcomingRow.title + " akan dibuka secara resmi pada " + openStr + " WIT.");

    var card = document.createElement("div");
    card.className = "b1-countdown-card";

    var head = document.createElement("div");
    head.className = "b1-countdown-head";
    var badge = document.createElement("span");
    badge.className = "b1-countdown-badge";
    badge.textContent = "⏳ Hitung Mundur Pembukaan Batch 1";
    head.appendChild(badge);
    card.appendChild(head);

    var grid = document.createElement("div");
    grid.className = "b1-countdown-grid";
    var units = ["Hari", "Jam", "Menit", "Detik"].map(function (lbl) {
      var box = document.createElement("div");
      box.className = "b1-countdown-unit";
      var val = document.createElement("strong");
      val.textContent = "00";
      var name = document.createElement("span");
      name.textContent = lbl;
      box.appendChild(val);
      box.appendChild(name);
      grid.appendChild(box);
      return val;
    });
    card.appendChild(grid);

    if (isPreviewMode()) {
      var previewLink = document.createElement("a");
      previewLink.className = "b1-btn-purple";
      previewLink.style.marginTop = "0.95rem";
      previewLink.href = "daftar.html?track=" + encodeURIComponent(path) + "&preview=batch1";
      previewLink.textContent = "🧪 Buka Formulir Uji Coba (Preview Panitia) →";
      card.appendChild(previewLink);
    }

    container.appendChild(card);

    function tick() {
      var diff = Math.max(0, openTs - Date.now());
      var d = Math.floor(diff / 86400000);
      var h = Math.floor((diff % 86400000) / 3600000);
      var m = Math.floor((diff % 3600000) / 60000);
      var s = Math.floor((diff % 60000) / 1000);
      units[0].textContent = String(d).padStart(2, "0");
      units[1].textContent = String(h).padStart(2, "0");
      units[2].textContent = String(m).padStart(2, "0");
      units[3].textContent = String(s).padStart(2, "0");
      if (diff === 0) {
        clearTimers();
        load();
      }
    }
    tick();
    if (typeof setInterval === "function") {
      timers.push(setInterval(tick, 1000));
    }
  }

  async function load() {
    clearTimers();
    sections.forEach(function (section) {
      section.querySelector("[data-opportunity-links]").replaceChildren();
    });
    try {
      var response = await fetch("/api/public-recruitments", { cache: "no-store" });
      if (!response.ok) throw new Error("recruitments_unavailable");
      var payload = await response.json();
      var rows = payload.recruitments;
      var upcomingRows = Array.isArray(payload.upcoming) ? payload.upcoming : [];
      if (!Array.isArray(rows)) throw new Error("invalid_recruitments_response");

      sections.forEach(function (section) {
        var path = section.getAttribute("data-opportunity");
        var matching = rows.filter(function (row) { return matchPath(row, path); });
        var now = Date.now();
        matching = matching.filter(function (row) {
          return (!row.opens_at || Date.parse(row.opens_at) <= now) && (!row.closes_at || Date.parse(row.closes_at) > now);
        });
        if (matching.length) {
          status(section, "Pendaftaran terbuka. Pilih angkatan yang ingin diikuti:");
          matching.forEach(function (row) { addLink(section, row); });
          return;
        }
        var upcoming = upcomingRows.find(function (row) {
          return matchPath(row, path) && row.opens_at && Date.parse(row.opens_at) > now;
        });
        if (upcoming) {
          renderCountdown(section, path, upcoming);
          return;
        }
        status(section, labels[path] + " saat ini tidak sedang dibuka.");
      });
    } catch (_error) {
      sections.forEach(function (section) { status(section, "Status belum dapat diverifikasi karena layanan sedang tidak tersedia."); });
    }
  }

  load();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") load();
  });
})();