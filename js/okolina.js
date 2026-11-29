/* "Liman 2 danas" - vazduh i Dunav (od 29. 11. 2026).
   Podatke upisuje alati/okolina.py u data/okolina.js (window.OKOLINA); na webu ga svaki sat
   osvežava GitHub zadatak. Ovde se samo crta: pločice na naslovnoj ([data-okolina]) i tabela
   kategorija na strani vazduh-i-dunav.html ([data-okolina-tabela]).
   SKALA je jedini izvor granica kategorija na sajtu - prepisana sa vazduh.sepa.gov.rs
   ("Indeks kvaliteta vazduha", satne vrednosti u µg/m³). */
(function () {
  "use strict";

  var KATEGORIJE = [
    { ime: "dobar", boja: "#50f0e6", tekst: "#063a37" },
    { ime: "prihvatljiv", boja: "#50ccaa", tekst: "#06352a" },
    { ime: "umeren", boja: "#f0e641", tekst: "#3a3604" },
    { ime: "zagađen", boja: "#ff5050", tekst: "#3d0606" },
    { ime: "veoma zagađen", boja: "#960032", tekst: "#ffffff" },
    { ime: "izuzetno zagađen", boja: "#7d2181", tekst: "#ffffff" }
  ];
  // gornje granice prvih pet kategorija; iznad poslednje je "izuzetno zagađen"
  var SKALA = {
    "PM2.5": [5, 15, 50, 90, 140],
    "PM10": [15, 45, 120, 195, 270],
    "NO2": [10, 25, 60, 100, 150],
    "O3": [60, 100, 120, 160, 180],
    "SO2": [20, 40, 125, 190, 275]
  };
  var REDOSLED = ["PM2.5", "PM10", "NO2", "O3", "SO2"];
  var OPIS = {
    "PM2.5": "sitne čestice",
    "PM10": "čestice",
    "NO2": "azot-dioksid",
    "O3": "prizemni ozon",
    "SO2": "sumpor-dioksid"
  };
  var SVEZE_SATI = 6;          // starije merenje se ne prikazuje kao trenutno

  function kategorija(materija, vrednost) {
    var g = SKALA[materija];
    for (var i = 0; i < g.length; i++) if (vrednost <= g[i]) return i;
    return g.length;
  }

  function el(oznaka, klasa, tekst) {
    var e = document.createElement(oznaka);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = tekst;
    return e;
  }

  var DANI = ["nedelja", "ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota"];
  function kadaDan(d) {
    var danas = new Date(), juce = new Date();
    juce.setDate(juce.getDate() - 1);
    if (d.toDateString() === danas.toDateString()) return "danas";
    if (d.toDateString() === juce.toDateString()) return "juče";
    return DANI[d.getDay()] + " " + d.getDate() + ". " + (d.getMonth() + 1) + ".";
  }
  function staro(kraj) {
    return isNaN(kraj) || (Date.now() - kraj.getTime()) / 36e5 > SVEZE_SATI;
  }

  function plocaVazduh(p, v) {
    p.textContent = "";
    var glava = el("div", "okolina-glava");
    glava.appendChild(el("h3", null, "Vazduh"));
    p.appendChild(glava);
    var izvor = el("p", "okolina-izvor",
      "Stanica \"Novi Sad Liman\", Narodnog fronta (oko 600 m od granice MZ) · izvor: SEPA, neprovereni satni podaci");

    // SEPA daje datum i početak sata po lokalnom vremenu: 11:00 = prosek od 11 do 12 h
    var pocetak = v ? new Date(v.datum + "T" + v.sat + ":00") : new Date(NaN);
    var kraj = new Date(pocetak.getTime() + 36e5);
    if (!v || staro(kraj)) {
      p.appendChild(el("p", "okolina-nema", "Nema svežih podataka sa stanice."));
      if (v && !isNaN(pocetak)) p.appendChild(el("p", "okolina-kada", "Poslednje merenje: " + kadaDan(pocetak) + ", " + pocetak.getHours() + "-" + kraj.getHours() + " h"));
      p.appendChild(izvor);
      return;
    }

    var najgora = -1, koliko = 0;
    var mreza = el("dl", "okolina-vrednosti");
    REDOSLED.forEach(function (m) {
      var x = v.vrednosti[m];
      if (typeof x !== "number") return;
      koliko++;
      var k = kategorija(m, x);
      if (k > najgora) najgora = k;
      var d = el("div", "okolina-vrednost");
      d.style.setProperty("--k-boja", KATEGORIJE[k].boja);
      d.title = OPIS[m] + ": " + KATEGORIJE[k].ime;
      d.appendChild(el("dt", null, m));
      d.appendChild(el("dd", null, String(Math.round(x))));
      mreza.appendChild(d);
    });
    var kat = KATEGORIJE[najgora];
    var znacka = el("span", "okolina-znacka", kat.ime);
    znacka.style.background = kat.boja;
    znacka.style.color = kat.tekst;
    glava.appendChild(znacka);

    var traka = el("div", "okolina-skala");
    traka.setAttribute("aria-hidden", "true");
    KATEGORIJE.forEach(function (k, i) {
      var s = el("span", i === najgora ? "je-tu" : "");
      s.style.background = k.boja;
      traka.appendChild(s);
    });
    p.appendChild(mreza);
    p.appendChild(traka);
    p.appendChild(el("p", "okolina-kada",
      "µg/m³, prosek " + kadaDan(pocetak) + " " + pocetak.getHours() + "-" + kraj.getHours() + " h" +
      (koliko < 5 ? " · izmereno " + koliko + " od 5 materija" : "")));
    p.appendChild(izvor);
  }

  function plocaDunav(p, d) {
    p.textContent = "";
    var glava = el("div", "okolina-glava");
    glava.appendChild(el("h3", null, "Dunav"));
    p.appendChild(glava);
    var izvor = el("p", "okolina-izvor", "Vodomer Novi Sad · izvor: RHMZ Srbije, privremeni podaci");
    var vreme = d ? new Date(d.vreme) : new Date(NaN);
    if (!d || staro(vreme)) {
      p.appendChild(el("p", "okolina-nema", "Nema svežih podataka sa vodomera."));
      if (d && !isNaN(vreme)) p.appendChild(el("p", "okolina-kada", "Poslednje merenje: " + kadaDan(vreme) + " u " + vreme.getHours() + " h, " + d.vodostaj + " cm"));
      p.appendChild(izvor);
      return;
    }

    var prog = d.prognoza || [];
    if (prog.length) {
      var razlika = prog[prog.length - 1].cm - d.vodostaj;
      var tok = razlika <= -3 ? "opada" : razlika >= 3 ? "raste" : "stagnira";
      glava.appendChild(el("span", "okolina-znacka okolina-znacka--reka", tok));
    }
    var broj = el("p", "okolina-broj");
    broj.appendChild(el("strong", null, d.vodostaj + " cm"));
    broj.appendChild(document.createTextNode(" " + kadaDan(vreme) + " u " + vreme.getHours() + " h"));
    p.appendChild(broj);

    if (d.redovna && d.vanredna) {
      var od = Math.min(-100, d.vodostaj), doo = Math.max(d.vanredna + 50, d.vodostaj);
      var pos = function (cm) { return ((cm - od) / (doo - od) * 100).toFixed(1) + "%"; };
      var tr = el("div", "okolina-reka");
      tr.setAttribute("role", "img");
      tr.setAttribute("aria-label", "Vodostaj " + d.vodostaj + " cm; redovna odbrana od poplava počinje na " + d.redovna + " cm, vanredna na " + d.vanredna + " cm");
      var voda = el("span", "okolina-reka-voda");
      voda.style.width = pos(d.vodostaj);
      tr.appendChild(voda);
      [["redovna", d.redovna], ["vanredna", d.vanredna]].forEach(function (g) {
        var c = el("span", "okolina-reka-granica okolina-reka-granica--" + g[0]);
        c.style.left = pos(g[1]);
        tr.appendChild(c);
      });
      p.appendChild(tr);
      p.appendChild(el("p", "okolina-kada",
        d.vodostaj < d.redovna
          ? "Ispod granice odbrane od poplava (redovna " + d.redovna + " cm, vanredna " + d.vanredna + " cm)"
          : d.vodostaj < d.vanredna
            ? "Iznad granice redovne odbrane od poplava (" + d.redovna + " cm)"
            : "Iznad granice vanredne odbrane od poplava (" + d.vanredna + " cm)"));
    }
    if (prog.length) {
      p.appendChild(el("p", "okolina-prognoza", "Prognoza RHMZ: " + prog.map(function (x) {
        return x.datum + " " + x.cm + " cm";
      }).join(" · ")));
    }
    p.appendChild(izvor);
  }

  function tabela(mesto) {
    // redovi su kategorije, kolone materije - tako staje u širinu teksta i na telefonu
    var t = el("table", "tabela-troskova okolina-tabela");
    var glava = el("tr");
    glava.appendChild(el("th", null, "Ocena"));
    REDOSLED.forEach(function (m) { glava.appendChild(el("th", null, m)); });
    var thead = el("thead");
    thead.appendChild(glava);
    t.appendChild(thead);
    var telo = el("tbody");
    KATEGORIJE.forEach(function (k, i) {
      var red = el("tr"), ime = el("td");
      var znacka = el("span", "okolina-znacka", k.ime);
      znacka.style.background = k.boja;
      znacka.style.color = k.tekst;
      ime.appendChild(znacka);
      red.appendChild(ime);
      REDOSLED.forEach(function (m) {
        var g = SKALA[m];
        red.appendChild(el("td", null, i === 0 ? "0-" + g[0] : i < g.length ? g[i - 1] + "-" + g[i] : "> " + g[g.length - 1]));
      });
      telo.appendChild(red);
    });
    t.appendChild(telo);
    mesto.textContent = "";
    mesto.appendChild(t);
    mesto.appendChild(el("p", "okolina-kada", "Vrednosti su u µg/m³, prosek za jedan sat. Izvor: SEPA, vazduh.sepa.gov.rs."));
  }

  function pokreni() {
    var o = window.OKOLINA || {};
    document.querySelectorAll("[data-okolina-vazduh]").forEach(function (p) { plocaVazduh(p, o.vazduh); });
    document.querySelectorAll("[data-okolina-dunav]").forEach(function (p) { plocaDunav(p, o.dunav); });
    document.querySelectorAll("[data-okolina-tabela]").forEach(tabela);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pokreni);
  else pokreni();
})();
