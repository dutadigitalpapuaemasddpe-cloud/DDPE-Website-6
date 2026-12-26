(function () {
  "use strict";

  function esc(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatRelation(rel) {
    var map = { ayah: "Ayah Kandung", ibu: "Ibu Kandung", wali: "Wali Resmi" };
    return map[String(rel || "").toLowerCase()] || (rel || "Orang Tua / Wali");
  }

  function formatDateId(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "........................................";
    try {
      return new Date(iso + "T00:00:00Z").toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC"
      });
    } catch (_err) {
      return iso;
    }
  }

  function buildLetterHtml(data) {
    var todayStr = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jayapura"
    });
    var trackTitle = data.track === "didpe"
      ? "Duta Inovasi Digital Papua Emas (DIDPE) — Batch 1"
      : "Duta Literasi Digital Papua Emas (DLDPE) — Batch 1";
    var domisili = [data.regency, data.province].filter(Boolean).join(", ") || "........................................";
    var logoUrl = new URL("assets/ddpe_logo_web.png", window.location.href).href;

    return "<!DOCTYPE html>\n" +
      "<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\"/>\n" +
      "<title>Surat Izin Orang Tua / Wali — " + esc(trackTitle) + "</title>\n" +
      "<style>\n" +
      "  @page { size: A4; margin: 18mm 20mm; }\n" +
      "  * { box-sizing: border-box; }\n" +
      "  body { font-family: 'Times New Roman', Georgia, serif; color: #111827; margin: 0; padding: 24px; background: #f3f4f6; line-height: 1.55; }\n" +
      "  .sheet { max-width: 780px; margin: 0 auto; background: #fff; padding: 36px 44px; box-shadow: 0 12px 32px rgba(0,0,0,0.12); border-radius: 8px; }\n" +
      "  .toolbar { max-width: 780px; margin: 0 auto 14px; display: flex; gap: 10px; justify-content: space-between; align-items: center; font-family: system-ui, sans-serif; background: #2e1065; color: #fff; padding: 12px 18px; border-radius: 12px; }\n" +
      "  .toolbar button { background: #fbbf24; color: #1e0b36; border: none; border-radius: 8px; padding: 9px 16px; font-weight: 700; cursor: pointer; font-size: 14px; }\n" +
      "  .kop { display: flex; align-items: center; gap: 16px; border-bottom: 3px double #2e1065; padding-bottom: 12px; margin-bottom: 20px; }\n" +
      "  .kop img { width: 66px; height: 66px; object-fit: contain; }\n" +
      "  .kop-text { flex: 1; text-align: center; }\n" +
      "  .kop-text h1 { margin: 0; font-size: 17px; letter-spacing: 0.04em; color: #2e1065; text-transform: uppercase; }\n" +
      "  .kop-text p { margin: 2px 0 0; font-size: 12px; color: #374151; }\n" +
      "  .doc-title { text-align: center; margin: 18px 0 16px; }\n" +
      "  .doc-title h2 { margin: 0; font-size: 16px; text-decoration: underline; text-transform: uppercase; letter-spacing: 0.04em; }\n" +
      "  .doc-title p { margin: 4px 0 0; font-size: 13px; color: #4c1d95; font-weight: 700; }\n" +
      "  p { font-size: 13.5px; margin: 0 0 10px; text-align: justify; }\n" +
      "  table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 13.5px; }\n" +
      "  td { padding: 3px 4px; vertical-align: top; }\n" +
      "  td.lbl { width: 215px; }\n" +
      "  td.sep { width: 14px; }\n" +
      "  .sigs { display: flex; justify-content: space-between; gap: 24px; margin-top: 28px; }\n" +
      "  .sig-col { width: 46%; text-align: center; font-size: 13px; }\n" +
      "  .sig-space { height: 74px; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 11px; }\n" +
      "  .sig-name { font-weight: 700; text-decoration: underline; }\n" +
      "  .note-box { margin-top: 24px; padding: 10px 14px; border: 1px dashed #6d28d9; background: #faf5ff; font-family: system-ui, sans-serif; font-size: 11.5px; color: #2e1065; border-radius: 6px; }\n" +
      "  @media print { body { background: #fff; padding: 0; } .toolbar { display: none !important; } .sheet { box-shadow: none; padding: 0; max-width: none; } }\n" +
      "</style>\n</head>\n<body>\n" +
      "<div class=\"toolbar\">\n" +
      "  <div><strong>Surat Izin Orang Tua / Wali (Usia &lt; 18 Tahun)</strong><br/><span style=\"font-size:12px;opacity:.88;\">Cetak / Simpan PDF → Tanda tangani → Kirim foto/scan &amp; serahkan ke Panitia sebelum 25 Januari 2027.</span></div>\n" +
      "  <button type=\"button\" onclick=\"window.print()\">🖨️ Cetak / Simpan PDF</button>\n" +
      "</div>\n" +
      "<div class=\"sheet\">\n" +
      "  <div class=\"kop\">\n" +
      "    <img src=\"" + esc(logoUrl) + "\" alt=\"Logo DDPE\"/>\n" +
      "    <div class=\"kop-text\">\n" +
      "      <h1>Duta Digital Papua Emas (DDPE)</h1>\n" +
      "      <p>Sayap Gerakan di bawah naungan Perkumpulan Karsa Muda Indonesia</p>\n" +
      "      <p>Kabupaten Mimika, Provinsi Papua Tengah · www.ddpe.my.id · info@ddpe.my.id · IG: @ddpe.id</p>\n" +
      "    </div>\n" +
      "  </div>\n" +
      "  <div class=\"doc-title\">\n" +
      "    <h2>Surat Izin Orang Tua / Wali</h2>\n" +
      "    <p>" + esc(trackTitle) + "</p>\n" +
      "  </div>\n" +
      "  <p>Saya yang bertanda tangan di bawah ini:</p>\n" +
      "  <table>\n" +
      "    <tr><td class=\"lbl\">Nama Lengkap Orang Tua / Wali</td><td class=\"sep\">:</td><td><strong>" + esc(data.guardian_name || "....................................................") + "</strong></td></tr>\n" +
      "    <tr><td class=\"lbl\">Hubungan dengan Calon Duta</td><td class=\"sep\">:</td><td>" + esc(formatRelation(data.guardian_relationship)) + "</td></tr>\n" +
      "    <tr><td class=\"lbl\">Nomor WhatsApp / Telepon</td><td class=\"sep\">:</td><td>" + esc(data.guardian_whatsapp || "....................................................") + "</td></tr>\n" +
      "    <tr><td class=\"lbl\">Alamat / Domisili</td><td class=\"sep\">:</td><td>" + esc(domisili) + "</td></tr>\n" +
      "  </table>\n" +
      "  <p>Dengan ini memberikan <strong>IZIN DAN PERSETUJUAN</strong> kepada anak/tanggungan saya:</p>\n" +
      "  <table>\n" +
      "    <tr><td class=\"lbl\">Nama Lengkap Calon Duta</td><td class=\"sep\">:</td><td><strong>" + esc(data.full_name || "....................................................") + "</strong></td></tr>\n" +
      "    <tr><td class=\"lbl\">Tanggal Lahir / Usia</td><td class=\"sep\">:</td><td>" + esc(formatDateId(data.birth_date)) + (data.age ? " (" + esc(data.age) + " tahun)" : "") + "</td></tr>\n" +
      "    <tr><td class=\"lbl\">Asal Sekolah / Instansi</td><td class=\"sep\">:</td><td>" + esc(data.school_or_institution || "....................................................") + "</td></tr>\n" +
      "    <tr><td class=\"lbl\">Nomor WhatsApp / Email</td><td class=\"sep\">:</td><td>" + esc([data.whatsapp, data.email].filter(Boolean).join(" / ") || "....................................................") + "</td></tr>\n" +
      "    <tr><td class=\"lbl\">Jalur Program Pilihan</td><td class=\"sep\">:</td><td><strong>" + esc(trackTitle) + "</strong> (Peserta Program · 3 Bulan Masa Aktif + 1 Bulan Serah Terima)</td></tr>\n" +
      (data.reference ? "    <tr><td class=\"lbl\">Nomor Referensi Pendaftaran</td><td class=\"sep\">:</td><td><strong>" + esc(data.reference) + "</strong></td></tr>\n" : "") +
      "  </table>\n" +
      "  <p>Untuk mengikuti seluruh rangkaian seleksi dan, apabila dinyatakan lolos, berpartisipasi sebagai Peserta Program <strong>" + esc(trackTitle) + "</strong> selama <strong>3 (tiga) bulan masa aktif + 1 (satu) bulan serah terima</strong> yang diselenggarakan oleh Duta Digital Papua Emas (DDPE) di bawah naungan Perkumpulan Karsa Muda Indonesia, meliputi pembekalan materi literasi/inovasi digital, kegiatan kolaborasi, serta aksi gerakan pemuda yang positif, edukatif, dan bertanggung jawab.</p>\n" +
      "  <p>Saya juga menyetujui pihak panitia DDPE menghubungi saya melalui nomor kontak di atas untuk keperluan verifikasi persetujuan orang tua/wali serta persetujuan publikasi dokumentasi kegiatan yang melibatkan anak/tanggungan saya apabila diperlukan.</p>\n" +
      "  <p>Demikian surat izin ini saya buat dengan penuh kesadaran tanpa paksaan dari pihak mana pun agar dapat dipergunakan sebagaimana mestinya.</p>\n" +
      "  <div class=\"sigs\">\n" +
      "    <div class=\"sig-col\">\n" +
      "      <p style=\"text-align:center;margin-bottom:2px;\">&nbsp;</p>\n" +
      "      <p style=\"text-align:center;\">Calon Duta,</p>\n" +
      "      <div class=\"sig-space\">(Tanda Tangan)</div>\n" +
      "      <div class=\"sig-name\">" + esc(data.full_name || "( ........................................ )") + "</div>\n" +
      "    </div>\n" +
      "    <div class=\"sig-col\">\n" +
      "      <p style=\"text-align:center;margin-bottom:2px;\">" + esc(data.regency || "Papua") + ", " + esc(todayStr) + "</p>\n" +
      "      <p style=\"text-align:center;\">Orang Tua / Wali yang Memberi Izin,</p>\n" +
      "      <div class=\"sig-space\">(Tanda Tangan Orang Tua / Wali)</div>\n" +
      "      <div class=\"sig-name\">" + esc(data.guardian_name || "( ........................................ )") + "</div>\n" +
      "    </div>\n" +
      "  </div>\n" +
      "  <div class=\"note-box\">\n" +
      "    <strong>Petunjuk Pengumpulan ke Panitia DDPE:</strong><br/>\n" +
      "    1. Cetak surat ini atau simpan sebagai PDF lalu cetak di kertas A4.<br/>\n" +
      "    2. Minta tanda tangan asli Orang Tua/Wali dan Calon Duta.<br/>\n" +
      "    3. <strong>Foto/scan dengan jelas lalu kirimkan ke Panitia &amp; serahkan berkas fisik ke panitia sebelum pendaftaran ditutup pada 25 Januari 2027 (23:59 WIT).</strong>\n" +
      "  </div>\n" +
      "</div>\n" +
      "<script>setTimeout(function(){ try { window.focus(); } catch(e){} }, 250);</script>\n" +
      "</body>\n</html>";
  }

  function openPrintable(data) {
    var html = buildLetterHtml(data || {});
    var win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      return true;
    }
    // Fallback download if popup blocked on mobile
    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "Surat-Izin-Orang-Tua-" + String((data && data.track) || "DDPE").toUpperCase() + "-Batch-1.html";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    return false;
  }

  window.DDPEConsentLetter = {
    openPrintable: openPrintable,
    buildLetterHtml: buildLetterHtml
  };
})();
