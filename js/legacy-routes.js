/* Known legacy detail anchors + Supabase Auth callback forwarder to app.ddpe.my.id. */
(function () {
  "use strict";
  var path = location.pathname;
  var isRootOrGate = path === "/" || path === "/index.html" || path === "/masuk.html";
  if (isRootOrGate) {
    var h = location.hash || "";
    var s = location.search || "";
    var isAuthHash = /(?:^#|&)(?:access_token|refresh_token|error_code|error_description)=|(?:^#|&)type=(?:invite|recovery|magiclink)\b/i.test(h);
    var isAuthQuery = /(?:^\?|&)(?:token_hash|code)=/i.test(s);
    if (isAuthHash || isAuthQuery) {
      var params = new URLSearchParams(s);
      if (!params.get("next")) params.set("next", "/atur-sandi");
      location.replace("https://app.ddpe.my.id/auth/confirm?" + params.toString() + h);
      return;
    }
  }

  var routes = {
    "tentang.html#visi-misi": "visi-misi.html",
    "struktur.html#pengurus-induk": "pengurus-induk.html",
    "struktur.html#pengurus-dldpe": "pengurus-dldpe.html",
    "struktur.html#pengurus-didpe": "pengurus-didpe.html",
    "program.html#dldpe": "program-dldpe.html",
    "program.html#didpe": "program-didpe.html",
    "program.html#amex": "program-amex.html",
    "kegiatan.html#agenda-mendatang": "agenda.html",
    "kegiatan.html#kegiatan-terlaksana": "kegiatan-terlaksana.html",
    "terlibat.html#dldpe": "pendaftaran-dldpe.html",
    "terlibat.html#didpe": "pendaftaran-didpe.html",
    "terlibat.html#volunteer": "pendaftaran-volunteer.html"
  };
  var key = path.split("/").pop() + location.hash;
  if (routes[key]) location.replace(routes[key] + location.search);
})();
