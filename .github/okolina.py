"""Vazduh i Dunav za pločicu "Liman 2 danas" na naslovnoj (od 29. 11. 2026).

Preuzme poslednja merenja i upiše ih u data/okolina.js (window.OKOLINA), koji sajt samo čita.
Posetilac tako ne priča ni sa jednim spoljnim servisom - pregledač učitava naš fajl.

    python Zbor/alati/okolina.py             osveži Zbor/data/okolina.js (lokalno, za proveru)
    python okolina.py <koren sajta>          isto za drugi folder (tako ga zove GitHub zadatak)

Na webu ga svaki sat pokreće GitHub zadatak u repozitorijumu liman2-zbor
(.github/workflows/okolina.yml; tamo ga postavlja alati/objavi_zbor.py, ovaj fajl je izvor).

Izvori (javni, bez ključa; samo Python standardna biblioteka):
- vazduh: SEPA, stanica "Novi Sad Liman" (RS1008A, Narodnog fronta), otvoreni podaci
  https://opendata.kosava.cloud - licenca otvorenih podataka (kao CC BY): izvor MORA da se navede;
  podaci su satni i neprovereni.
- Dunav: RHMZ Srbije, hidrološka stanica Novi Sad (42035) - RSS poslednjeg merenja i dnevna
  prognoza vodostaja (https://www.hidmet.gov.rs/latin/prognoza/prognoza_voda.php); privremeni podaci.

Ako jedan izvor ne odgovori, za njega ostaje ono što je već bilo u fajlu (sa svojim vremenom
merenja) - sajt po tom vremenu sam odluči da li je merenje sveže. Ništa se ne izmišlja.
Kategoriju vazduha računa sajt (js/okolina.js), po SEPA tabeli; ovde se upisuju samo merenja.
"""

import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

UA = {"User-Agent": "zbor-okolina/1.0"}
SEPA = "https://opendata.kosava.cloud/1/stations/3/measurements/last_hour"
RHMZ_RSS = "https://www.hidmet.gov.rs/data/hid_nrt_feed_rss_atom/global_vodostaji_lat.rss"
RHMZ_PROGNOZA = "https://www.hidmet.gov.rs/latin/prognoza/prognoza_voda.php"
DUNAV_NOVI_SAD = "42035"
ZAGADJIVACI = ("PM2.5", "PM10", "NO2", "O3", "SO2")      # ovih pet ulazi u SEPA indeks


def preuzmi(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read().decode("utf-8", errors="replace")


def vazduh():
    d = json.loads(preuzmi(SEPA))
    sati = d.get("hours") or []
    if not sati:
        raise ValueError("SEPA nije vratila nijedan sat")
    sat = sati[-1]
    vrednosti = {}
    for k in sat.get("components", []):
        ime, v = k.get("short_name"), k.get("value")
        if ime in ZAGADJIVACI and isinstance(v, (int, float)):
            vrednosti[ime] = round(v, 1)
    if not vrednosti:
        raise ValueError("SEPA: nema nijedne od pet zagađujućih materija")
    # SEPA daje datum i početak sata po lokalnom vremenu (11:00:00 = prosek od 11 do 12 h)
    return {
        "stanica": d.get("station_name") or "Novi Sad Liman",
        "datum": sat["date"],
        "sat": sat["time"][:5],
        "vrednosti": vrednosti,
    }


def dunav():
    rss = preuzmi(RHMZ_RSS)
    stavka = next((s for s in re.findall(r"<item>(.*?)</item>", rss, re.S)
                   if f"<hyd:stationId>{DUNAV_NOVI_SAD}</hyd:stationId>" in s), None)
    if not stavka:
        raise ValueError("RHMZ: nema stanice Novi Sad u RSS-u")
    m = re.search(r'<hyd:waterStage[^>]*dateTime="([^"]+)"[^>]*>(-?\d+)</hyd:waterStage>', stavka)
    if not m:
        raise ValueError("RHMZ: nema vodostaja za Novi Sad")
    out = {"vreme": m.group(1), "vodostaj": int(m.group(2))}

    # prognoza za 4 dana i granice odbrane (strana se menja jednom dnevno, u 12 h)
    try:
        s = preuzmi(RHMZ_PROGNOZA)
        red = re.search(r"hm_id=" + DUNAV_NOVI_SAD + r"\".*?</tr>", s, re.S)
        brojevi = [int(x) for x in re.findall(r"<td[^>]*>\s*(-?\d+)\s*</td>", red.group(0))] if red else []
        datumi = re.findall(r"<td class=\"siva75\">(\d{2}\.\d{2}\.)</td>", s)[:5]
        if len(brojevi) == 7 and len(datumi) == 5:
            out["prognoza"] = [{"datum": dt, "cm": cm} for dt, cm in zip(datumi[1:], brojevi[1:5])]
            out["prognozaOd"] = datumi[0]
            out["redovna"], out["vanredna"] = brojevi[5], brojevi[6]
    except Exception as e:                                   # prognoza nije obavezna
        print("RHMZ prognoza:", e, file=sys.stderr)
    return out


def main():
    koren = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    fajl = koren / "data" / "okolina.js"
    staro = {}
    if fajl.is_file():
        m = re.search(r"window\.OKOLINA\s*=\s*(\{.*\})\s*;", fajl.read_text(encoding="utf-8"), re.S)
        staro = json.loads(m.group(1)) if m else {}

    novo = dict(staro)
    for kljuc, funkcija in (("vazduh", vazduh), ("dunav", dunav)):
        try:
            novo[kljuc] = funkcija()
        except Exception as e:
            print(f"{kljuc}: {e} - ostaje prethodno merenje", file=sys.stderr)

    if not novo.get("vazduh") and not novo.get("dunav"):
        sys.exit("Nijedan izvor nije odgovorio, a ranijih podataka nema - fajl nije menjan.")
    if {k: novo.get(k) for k in ("vazduh", "dunav")} == {k: staro.get(k) for k in ("vazduh", "dunav")}:
        print("Nema novih merenja.")
        return
    novo["preuzeto"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    fajl.write_text(
        "// Vazduh (SEPA, stanica Novi Sad Liman) i Dunav (RHMZ, Novi Sad) za pločicu \"Liman 2 danas\".\n"
        "// Pravi ga alati/okolina.py (na webu svaki sat GitHub zadatak) - ne menjati ručno.\n"
        "window.OKOLINA = " + json.dumps(novo, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8", newline="\n")
    print(f"Upisano: {fajl}")


if __name__ == "__main__":
    main()
