'use strict';

/*
 * Gutachten-Fotos auf 13 cm
 *
 * Aufbau dieser Datei:
 *   1. Feste Werte und Zustand
 *   2. Hilfsfunktionen
 *   3. JPG und Metadaten (EXIF)
 *   4. Bild verkleinern und drehen
 *   5. Ordner und Dateien
 *   6. Zuordnungsliste (Log)
 *   7. Anzeige
 *   8. Liste der Fotos
 *   9. Verarbeitung
 *  10. Bedienung
 */
(() => {

  // ---------------------------------------------------------------------
  // 1. Feste Werte und Zustand
  // ---------------------------------------------------------------------

  const DPI = 300;
  const CM_PRO_ZOLL = 2.54;
  const LANGE_SEITE = Math.floor(13 / CM_PRO_ZOLL * DPI); // 13 cm = 1535 Bildpunkte
  const JPG_QUALITAET = 0.9;
  const KOPF_BYTES = 256 * 1024;       // so viel reicht, um die Metadaten zu lesen
  const EXIF_HOECHSTENS = 65535 - 8;   // ein Abschnitt im JPG fasst höchstens 64 KB

  const el = (id) => document.getElementById(id);

  const stand = {
    fotos: [],
    input: null,          // gewählter Input-Ordner
    export: null,         // gewählter Export-Ordner
    laeuft: false,
    logText: '',
    naechsteNummer: 1,
    gezeigt: null,        // Foto in der Vorschau
  };

  // Zähler: Eine neue Runde macht ältere, noch laufende Arbeiten ungültig.
  const runde = { laden: 0, vorschau: 0, export: 0 };

  /** Fehler an einem einzelnen Foto. Die anderen Fotos laufen weiter. */
  class FotoFehler extends Error {
    constructor(grund, tipp = '') {
      super(grund);
      this.tipp = tipp;
    }
  }

  /** Fehler beim Speichern. Die Verarbeitung hält an. */
  class OrdnerFehler extends Error {}

  // ---------------------------------------------------------------------
  // 2. Hilfsfunktionen
  // ---------------------------------------------------------------------

  /** Ersetzt Leerzeichen und unerlaubte Zeichen durch einen Bindestrich. */
  function sauberesAktenzeichen(text) {
    return text.normalize('NFC')
      .replace(/[\s/\\:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '');
  }

  /** Ordnernamen dürfen Leerzeichen behalten. */
  function saubererOrdnername(text) {
    return text.normalize('NFC')
      .replace(/[/\\:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/^[\s.]+|[\s.]+$/g, '');
  }

  /**
   * Vorschlag für den Zielordner, zum Beispiel „118_PANA-verkleinert“.
   * Leer ohne Input-Ordner und bei einem ganzen Laufwerk wie „E:\“, denn daneben gibt es keinen Platz.
   */
  function zielordnerVorschlag() {
    if (!stand.input || /^([a-z]:)?[\\/]?$/i.test(stand.input.name)) return '';
    return `${saubererOrdnername(stand.input.name)}-verkleinert`;
  }

  const aktenzeichen = () => sauberesAktenzeichen(el('akz').value);
  const fotoName = (akz, nummer) => `${akz}_Bild_${String(nummer).padStart(3, '0')}.jpg`;
  const logName = (akz) => `${akz}_Zuordnung.md`;

  const mehrzahl = (n) => (n === 1 ? '1 Foto' : `${n} Fotos`);

  function minutenSekunden(ms) {
    const s = Math.round(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  const alsCm = (px) => (px / DPI * CM_PRO_ZOLL)
    .toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const groesseInCm = (breite, hoehe) => `${alsCm(breite)} x ${alsCm(hoehe)} cm`;

  /** Übersetzt Fehler des Browsers in einfache Sprache. */
  function erklaere(fehler) {
    switch (fehler.name) {
      case 'NotFoundError': return 'Der Ordner oder die Datei ist nicht mehr vorhanden.';
      case 'NotAllowedError':
      case 'NoModificationAllowedError': return 'Der Browser hat keine Erlaubnis dafür.';
      case 'QuotaExceededError': return 'Auf dem Datenträger ist kein Platz mehr.';
      case 'NotReadableError': return 'Die Datei lässt sich nicht lesen.';
      default: return fehler.message || String(fehler);
    }
  }

  // ---------------------------------------------------------------------
  // 3. JPG und Metadaten (EXIF)
  // ---------------------------------------------------------------------

  const beginntMit = (b, werte, ab = 0) => werte.every((w, i) => b[ab + i] === w);

  /** Prüft am Dateianfang, ob es wirklich ein JPG ist. Die Endung allein reicht nicht. */
  function pruefeArt(b) {
    if (beginntMit(b, [0xFF, 0xD8, 0xFF])) return;
    if (b.length === 0) throw new FotoFehler('Datei ist leer');

    let art = '';
    if (beginntMit(b, [0x49, 0x49, 0x2A, 0x00]) || beginntMit(b, [0x4D, 0x4D, 0x00, 0x2A])) art = 'ein TIFF-Bild';
    else if (beginntMit(b, [0x89, 0x50, 0x4E, 0x47])) art = 'ein PNG-Bild';
    else if (beginntMit(b, [0x66, 0x74, 0x79, 0x70], 4)) art = 'ein HEIC-Bild';

    if (art) {
      throw new FotoFehler(`kein echtes JPG, sondern ${art}`,
        'Bitte das Original direkt von der Kamera kopieren.');
    }
    throw new FotoFehler('Datei beschädigt oder kein JPG');
  }

  /** Sucht den EXIF-Block. Liefert null, wenn das Foto keinen hat. */
  function suchExif(b) {
    let pos = 2;
    while (pos + 4 <= b.length && b[pos] === 0xFF) {
      const marke = b[pos + 1];
      if (marke === 0xFF) { pos += 1; continue; }
      if (marke === 0xDA || marke === 0xD9) break;
      const laenge = (b[pos + 2] << 8) | b[pos + 3];
      if (laenge < 2) break;
      if (marke === 0xE1 && beginntMit(b, [0x45, 0x78, 0x69, 0x66, 0, 0], pos + 4)) {
        return b.slice(pos + 10, pos + 2 + laenge);
      }
      pos += 2 + laenge;
    }
    return null;
  }

  /**
   * Prüft, ob das JPG bis zur Endmarke reicht.
   * Der Browser zeigt halbe Fotos sonst ohne Meldung mit grauer Fläche an.
   */
  function istVollstaendig(b) {
    let pos = 2;
    while (pos + 1 < b.length) {
      if (b[pos] !== 0xFF) return false;
      const marke = b[pos + 1];
      if (marke === 0xFF) { pos += 1; continue; }
      if (marke === 0xD9) return true;
      if (marke === 0x01 || (marke >= 0xD0 && marke <= 0xD7)) { pos += 2; continue; }
      if (pos + 4 > b.length) return false;
      pos += 2 + ((b[pos + 2] << 8) | b[pos + 3]);
      if (marke !== 0xDA) continue;

      // Bilddaten bis zur nächsten echten Marke überspringen
      for (;;) {
        pos = b.indexOf(0xFF, pos);
        if (pos < 0 || pos + 1 >= b.length) return false;
        const folge = b[pos + 1];
        if (folge === 0 || (folge >= 0xD0 && folge <= 0xD7)) pos += 2;
        else if (folge === 0xFF) pos += 1;
        else break;
      }
    }
    return false;
  }

  /** Öffnet einen EXIF-Block. Falsche Angaben darin lösen einen Fehler aus. */
  function oeffneExif(b) {
    const sicht = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const klein = b[0] === 0x49 && b[1] === 0x49;
    if (!klein && !(b[0] === 0x4D && b[1] === 0x4D)) throw new Error('EXIF nicht lesbar');
    const x = {
      u16: (p) => sicht.getUint16(p, klein),
      u32: (p) => sicht.getUint32(p, klein),
      setze16: (p, w) => sicht.setUint16(p, w, klein),
      setze32: (p, w) => sicht.setUint32(p, w, klein),
      /** Liest ein Verzeichnis. Die Karte zeigt zu jeder Angabe ihre Stelle im Block. */
      verzeichnis(start) {
        const anzahl = x.u16(start);
        const stellen = new Map();
        for (let i = 0; i < anzahl; i += 1) {
          const p = start + 2 + i * 12;
          x.u32(p + 8);
          stellen.set(x.u16(p), p);
        }
        return { stellen, folgeZeiger: start + 2 + anzahl * 12 };
      },
      /** Schreibt eine ganze Zahl, wenn es die Angabe gibt. */
      setzeZahl(p, wert) {
        if (p === undefined) return;
        const typ = x.u16(p + 2);
        if (typ === 3) { x.setze16(p + 8, wert); x.setze16(p + 10, 0); }
        if (typ === 4) x.setze32(p + 8, wert);
      },
    };
    if (x.u16(2) !== 42) throw new Error('EXIF nicht lesbar');
    return x;
  }

  /** Aufnahmezeitpunkt als Text, zum Beispiel „14.03.2026, 10:22:05“. */
  function leseAufnahmezeit(exif) {
    try {
      const x = oeffneExif(exif);
      const haupt = x.verzeichnis(x.u32(4)).stellen;
      const kamera = x.verzeichnis(x.u32(haupt.get(0x8769) + 8)).stellen;
      const start = x.u32(kamera.get(0x9003) + 8);
      const text = String.fromCharCode(...exif.subarray(start, start + 19));
      const t = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text);
      if (!t || t[1] === '0000') return null;
      return `${t[3]}.${t[2]}.${t[1]}, ${t[4]}:${t[5]}:${t[6]}`;
    } catch {
      return null;
    }
  }

  /**
   * Übernimmt den ganzen EXIF-Block und ändert nur, was nicht mehr stimmt:
   * dpi, Bildgröße, Drehung und das alte Mini-Vorschaubild.
   * Alle anderen Angaben bleiben an ihrer Stelle, damit auch die Herstellerdaten gültig bleiben.
   */
  function passeExifAn(original, breite, hoehe) {
    let b = original.slice();
    let x = oeffneExif(b);
    const haupt = x.verzeichnis(x.u32(4));

    // Altes Mini-Vorschaubild entfernen
    const zweites = x.u32(haupt.folgeZeiger);
    x.setze32(haupt.folgeZeiger, 0);
    if (zweites) {
      try {
        const mini = x.verzeichnis(zweites).stellen;
        if (mini.has(0x0201) && mini.has(0x0202)) {
          const start = x.u32(mini.get(0x0201) + 8);
          const ende = start + x.u32(mini.get(0x0202) + 8);
          if (start >= 8 && ende <= b.length) {
            b.fill(0, start, ende);
            if (b.subarray(ende).every((w) => w === 0)) b = b.slice(0, start);
            x = oeffneExif(b);
          }
        }
      } catch { /* Verzeichnis nicht lesbar: Der Verweis darauf ist schon gelöscht. */ }
    }

    x.setzeZahl(haupt.stellen.get(0x0100), breite);
    x.setzeZahl(haupt.stellen.get(0x0101), hoehe);
    x.setzeZahl(haupt.stellen.get(0x0112), 1); // Lage „normal“
    if (haupt.stellen.has(0x8769)) {
      const kamera = x.verzeichnis(x.u32(haupt.stellen.get(0x8769) + 8)).stellen;
      x.setzeZahl(kamera.get(0xA002), breite);
      x.setzeZahl(kamera.get(0xA003), hoehe);
    }

    // Auflösung eintragen
    const dpiX = haupt.stellen.get(0x011A);
    const dpiY = haupt.stellen.get(0x011B);
    const einheit = haupt.stellen.get(0x0128);
    if (dpiX && dpiY && einheit) {
      for (const p of [dpiX, dpiY]) {
        x.setze32(x.u32(p + 8), DPI);
        x.setze32(x.u32(p + 8) + 4, 1);
      }
      x.setzeZahl(einheit, 2); // Punkte pro Zoll
      return b;
    }
    return ergaenzeAufloesung(b, haupt.stellen);
  }

  /** Fehlt die Auflösung im Original, wird das Hauptverzeichnis ergänzt ans Ende geschrieben. */
  function ergaenzeAufloesung(b, stellen) {
    const alte = [...stellen].filter(([nr]) => ![0x011A, 0x011B, 0x0128].includes(nr));
    const start = b.length + (b.length % 2);
    const anzahl = alte.length + 3;
    const ende = start + 2 + anzahl * 12 + 4;
    if (ende + 8 > EXIF_HOECHSTENS) return b; // kein Platz: Der JPG-Kopf enthält die 300 dpi trotzdem

    const neu = new Uint8Array(ende + 8);
    neu.set(b);
    const x = oeffneExif(neu);
    const eintraege = [
      ...alte.map(([nr, p]) => ({ nr, p })),
      { nr: 0x011A, typ: 5, wert: ende },
      { nr: 0x011B, typ: 5, wert: ende },
      { nr: 0x0128, typ: 3, wert: 2 },
    ].sort((a, c) => a.nr - c.nr);

    x.setze16(start, anzahl);
    eintraege.forEach((e, i) => {
      const p = start + 2 + i * 12;
      if (e.p !== undefined) { neu.set(b.subarray(e.p, e.p + 12), p); return; }
      x.setze16(p, e.nr);
      x.setze16(p + 2, e.typ);
      x.setze32(p + 4, 1);
      if (e.typ === 3) x.setze16(p + 8, e.wert); else x.setze32(p + 8, e.wert);
    });
    x.setze32(ende, DPI);
    x.setze32(ende + 4, 1);
    x.setze32(4, start);
    return neu;
  }

  /** Setzt das fertige JPG zusammen: Kopf mit 300 dpi, Metadaten, Bild. */
  function baueJpg(bild, exif) {
    const kopf = new Uint8Array([
      0xFF, 0xD8,
      0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 2,
      1, DPI >> 8, DPI & 255, DPI >> 8, DPI & 255, 0, 0,
    ]);
    const teile = [kopf];
    if (exif) {
      const laenge = exif.length + 8;
      teile.push(new Uint8Array([0xFF, 0xE1, laenge >> 8, laenge & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]), exif);
    }
    // Alles übernehmen außer dem alten Kopf und alten Metadaten
    let pos = 2;
    while (bild[pos + 1] !== 0xDA) {
      const ende = pos + 2 + ((bild[pos + 2] << 8) | bild[pos + 3]);
      if (bild[pos + 1] !== 0xE0 && bild[pos + 1] !== 0xE1) teile.push(bild.subarray(pos, ende));
      pos = ende;
    }
    teile.push(bild.subarray(pos));
    return new Blob(teile, { type: 'image/jpeg' });
  }

  // ---------------------------------------------------------------------
  // 4. Bild verkleinern und drehen
  // ---------------------------------------------------------------------

  /** Öffnet das Foto so, wie die Kamera es gehalten hat. */
  async function oeffneBild(datei) {
    try {
      return await createImageBitmap(datei, { imageOrientation: 'from-image' });
    } catch {
      throw new FotoFehler('Datei beschädigt');
    }
  }

  function pruefeGroesse(bild) {
    const lang = Math.max(bild.width, bild.height);
    if (lang < LANGE_SEITE) {
      throw new FotoFehler(`zu klein, die lange Seite hat nur ${lang} statt ${LANGE_SEITE} Bildpunkte`);
    }
  }

  /** Die lange Seite wird 13 cm, die kurze folgt aus dem Seitenverhältnis. */
  function zielMasse(breite, hoehe) {
    const faktor = LANGE_SEITE / Math.max(breite, hoehe);
    return {
      breite: Math.max(1, Math.round(breite * faktor)),
      hoehe: Math.max(1, Math.round(hoehe * faktor)),
    };
  }

  /** Zeichnet ein Bild in der gewünschten Größe und Drehung auf eine Fläche. */
  function zeichne(flaeche, bild, breite, hoehe, drehung) {
    const quer = drehung % 180 !== 0;
    flaeche.width = quer ? hoehe : breite;
    flaeche.height = quer ? breite : hoehe;
    const stift = flaeche.getContext('2d');
    stift.imageSmoothingEnabled = true;
    stift.imageSmoothingQuality = 'high';
    stift.translate(flaeche.width / 2, flaeche.height / 2);
    stift.rotate(drehung * Math.PI / 180);
    stift.drawImage(bild, -breite / 2, -hoehe / 2, breite, hoehe);
    return flaeche;
  }

  /** Macht aus einem Original die fertige JPG-Datei. */
  async function verarbeite(foto) {
    const datei = await leseDatei(foto);
    const bytes = new Uint8Array(await datei.arrayBuffer());
    pruefeArt(bytes);
    const exif = suchExif(bytes);
    foto.zeit = exif && leseAufnahmezeit(exif);
    if (!istVollstaendig(bytes)) throw new FotoFehler('Datei beschädigt, das Bild ist unvollständig');

    const bild = await oeffneBild(datei);
    try {
      foto.breite = bild.width;
      foto.hoehe = bild.height;
      if (!foto.hatMini) setzeMini(foto, bild);
      pruefeGroesse(bild);
      zeigeOriginal(foto, bild);

      const ziel = zielMasse(bild.width, bild.height);
      const flaeche = zeichne(new OffscreenCanvas(1, 1), bild, ziel.breite, ziel.hoehe, foto.drehung);
      const jpg = await flaeche.convertToBlob({ type: 'image/jpeg', quality: JPG_QUALITAET });

      let neuesExif = null;
      let warnung = '';
      if (exif) {
        try {
          neuesExif = passeExifAn(exif, flaeche.width, flaeche.height);
        } catch {
          warnung = 'ohne Metadaten, weil sie im Original beschädigt sind';
        }
      }
      return {
        blob: baueJpg(new Uint8Array(await jpg.arrayBuffer()), neuesExif),
        breite: flaeche.width,
        hoehe: flaeche.height,
        warnung,
      };
    } finally {
      bild.close();
    }
  }

  // ---------------------------------------------------------------------
  // 5. Ordner und Dateien
  // ---------------------------------------------------------------------

  /** Öffnet die Ordnerauswahl. Liefert null, wenn der Nutzer abbricht. */
  async function waehleOrdner(optionen) {
    try {
      return await window.showDirectoryPicker(optionen);
    } catch (fehler) {
      if (fehler.name === 'AbortError') return null;
      throw fehler;
    }
  }

  async function leseDatei(foto) {
    try {
      return await foto.datei.getFile();
    } catch {
      throw new FotoFehler('Datei ist nicht mehr lesbar');
    }
  }

  async function findeFotos(ordner) {
    const fotos = [];
    for await (const [name, eintrag] of ordner.entries()) {
      // Dateien mit Punkt am Anfang sind versteckte Hilfsdateien des Mac.
      if (eintrag.kind === 'file' && /\.jpe?g$/i.test(name) && !name.startsWith('.')) {
        fotos.push({
          name, datei: eintrag, gewaehlt: true, drehung: 0,
          zustand: 'wartet', text: '', zeit: undefined, ergebnis: null, zeile: null,
        });
      }
    }
    return fotos.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  }

  /** Datei öffnen, die es schon gibt. Liefert null, wenn sie fehlt. */
  async function vorhandeneDatei(ordner, name) {
    try {
      return await ordner.getFileHandle(name);
    } catch (fehler) {
      if (fehler.name === 'NotFoundError') return null;
      throw fehler;
    }
  }

  async function schreibe(datei, inhalt) {
    const strom = await datei.createWritable();
    await strom.write(inhalt);
    await strom.close();
  }

  /** Speichert ein Foto unter der nächsten freien Nummer. Überschreibt nie. */
  async function speichereFoto(blob, akz) {
    const ordner = stand.export;
    let nummer = stand.naechsteNummer;
    let name = fotoName(akz, nummer);
    try {
      while (await vorhandeneDatei(ordner, name)) {
        nummer += 1;
        name = fotoName(akz, nummer);
      }
      const datei = await ordner.getFileHandle(name, { create: true });
      try {
        await schreibe(datei, blob);
        if ((await datei.getFile()).size !== blob.size) throw new Error('Die Datei ist unvollständig.');
      } catch (fehler) {
        await ordner.removeEntry(name).catch(() => {}); // angefangene Datei wegräumen
        throw fehler;
      }
      stand.naechsteNummer = nummer + 1;
      return { datei, name, nummer };
    } catch (fehler) {
      throw new OrdnerFehler(erklaere(fehler));
    }
  }

  /** Liest aus dem Export-Ordner die nächste freie Nummer und das vorhandene Log. */
  async function leseExportStand() {
    runde.export += 1;
    const meine = runde.export;
    const akz = aktenzeichen();
    let nummer = 1;
    let text = '';
    if (stand.export && akz) {
      const anfang = `${akz}_bild_`.toLowerCase();
      for await (const name of stand.export.keys()) {
        const klein = name.toLowerCase();
        const treffer = klein.startsWith(anfang) && /^(\d+)\.jpe?g$/.exec(klein.slice(anfang.length));
        if (treffer) nummer = Math.max(nummer, Number(treffer[1]) + 1);
      }
      const datei = await vorhandeneDatei(stand.export, logName(akz));
      if (datei) text = await (await datei.getFile()).text();
    }
    if (meine !== runde.export) return;
    stand.naechsteNummer = nummer;
    stand.logText = text;
    el('akz-name').textContent = akz ? fotoName(akz, nummer) : '–';
    zeigeLog();
  }

  async function aktualisiereExport() {
    try {
      await leseExportStand();
      zeigeFehler('export-fehler', '');
    } catch (fehler) {
      zeigeFehler('export-fehler', `Der Export-Ordner lässt sich nicht lesen. ${erklaere(fehler)}`);
    }
  }

  // ---------------------------------------------------------------------
  // 6. Zuordnungsliste (Log)
  // ---------------------------------------------------------------------

  const SPALTEN = ['Nr.', 'Neue Datei', 'Original-Datei', 'Aufgenommen am', 'Größe'];

  const alsZeile = (zellen) =>
    `| ${zellen.map((z) => String(z).replace(/\\/g, '\\\\').replace(/\|/g, '\\|')).join(' | ')} |\n`;

  /** Beginnt im Log einen neuen Abschnitt. Alte Einträge bleiben stehen. */
  function neuerLogAbschnitt() {
    const jetzt = new Date();
    const tag = jetzt.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const zeit = jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const bisher = stand.logText.trim()
      ? `${stand.logText.trimEnd()}\n`
      : `# Zuordnung der Fotos: ${el('akz').value.trim()}\n`;
    stand.logText = `${bisher}\n## Durchgang vom ${tag}, ${zeit} Uhr\n\n`
      + `Input-Ordner: ${stand.input.name}\n\n`
      + alsZeile(SPALTEN)
      + `|${SPALTEN.map(() => '---').join('|')}|\n`;
  }

  /** Ergänzt eine Zeile und speichert das Log sofort. */
  async function protokolliere(akz, zellen) {
    stand.logText += alsZeile(zellen);
    try {
      const datei = await stand.export.getFileHandle(logName(akz), { create: true });
      await schreibe(datei, stand.logText);
    } catch (fehler) {
      throw new OrdnerFehler(`Das Log lässt sich nicht schreiben. ${erklaere(fehler)}`);
    }
    zeigeLog(true);
  }

  /** Zerlegt eine Tabellenzeile. „\|“ ist ein Strich im Text, keine Spaltengrenze. */
  function zerlegeZeile(zeile) {
    const zellen = [''];
    const inhalt = zeile.trim().replace(/^\|/, '').replace(/\|$/, '');
    for (let i = 0; i < inhalt.length; i += 1) {
      if (inhalt[i] === '\\' && i + 1 < inhalt.length) { i += 1; zellen[zellen.length - 1] += inhalt[i]; }
      else if (inhalt[i] === '|') zellen.push('');
      else zellen[zellen.length - 1] += inhalt[i];
    }
    return zellen.map((z) => z.trim());
  }

  function neu(art, text = '', klasse = '') {
    const knoten = document.createElement(art);
    if (text) knoten.textContent = text;
    if (klasse) knoten.className = klasse;
    return knoten;
  }

  /** Zeigt das Log als lesbare Tabelle. */
  function zeigeLog(nachUnten = false) {
    const akz = aktenzeichen();
    const feld = el('log-inhalt');
    el('log-name').textContent = stand.export && akz ? logName(akz) : 'Zuordnung der alten und neuen Dateinamen';
    if (!stand.logText.trim()) {
      feld.replaceChildren(neu('p', 'Noch kein Log vorhanden', 'leer'));
      return;
    }
    const inhalt = document.createDocumentFragment();
    let tabelle = null;
    for (const zeile of stand.logText.split(/\r?\n/)) {
      if (zeile.startsWith('|')) {
        if (/^[|\s:-]+$/.test(zeile)) continue; // Trennlinie unter den Überschriften
        const kopf = !tabelle;
        if (kopf) { tabelle = neu('table'); inhalt.append(tabelle); }
        const reihe = neu('tr');
        for (const zelle of zerlegeZeile(zeile)) reihe.append(neu(kopf ? 'th' : 'td', zelle));
        tabelle.append(reihe);
        continue;
      }
      tabelle = null;
      if (zeile.startsWith('## ')) inhalt.append(neu('h4', zeile.slice(3)));
      else if (zeile.startsWith('# ')) inhalt.append(neu('h3', zeile.slice(2)));
      else if (zeile.trim()) inhalt.append(neu('p', zeile));
    }
    feld.replaceChildren(inhalt);
    if (nachUnten) feld.scrollTop = feld.scrollHeight;
  }

  // ---------------------------------------------------------------------
  // 7. Anzeige
  // ---------------------------------------------------------------------

  function zeigeStand(id, text) {
    el(id).textContent = text || 'Noch kein Ordner gewählt';
    el(id).classList.toggle('leer', !text);
  }

  function zeigeFehler(id, text) {
    el(id).textContent = text;
    el(id).hidden = !text;
  }

  function zeigeMeldung(text, istFehler = false) {
    zeigeFehler('meldung', text);
    el('meldung').classList.toggle('fehler', istFehler);
  }

  /** Schaltet Knöpfe ein und aus und sagt, was noch fehlt. */
  function aktualisiere() {
    const gewaehlt = stand.fotos.filter((f) => f.gewaehlt).length;
    const fehlt = [];
    if (!aktenzeichen()) fehlt.push('Aktenzeichen');
    if (!stand.input) fehlt.push('Input-Ordner');
    if (!stand.export) fehlt.push('Export-Ordner');
    if (stand.input && !gewaehlt) fehlt.push('mindestens ein ausgewähltes Foto');

    el('start').disabled = stand.laeuft || fehlt.length > 0;
    el('start').textContent = stand.laeuft ? 'Fotos werden bearbeitet …' : 'Fotos bearbeiten';
    el('start-hinweis').textContent = stand.laeuft
      ? 'Bitte die Seite geöffnet lassen.'
      : fehlt.length ? `Es fehlt noch: ${fehlt.join(', ')}` : `${mehrzahl(gewaehlt)} bereit`;

    el('auswahl').textContent = stand.fotos.length
      ? `${gewaehlt} von ${stand.fotos.length} ausgewählt`
      : 'Noch keine Fotos geladen';

    const vorschlag = zielordnerVorschlag();
    el('vorschlag-name').textContent = vorschlag;
    el('vorschlag-ort').textContent = vorschlag && stand.input.name;
    el('export-vorschlag').hidden = !vorschlag || (stand.export !== null && stand.export.name === vorschlag);

    for (const id of ['akz', 'input-waehlen', 'export-waehlen', 'export-neu']) el(id).disabled = stand.laeuft;
    for (const foto of stand.fotos) {
      foto.zeile.draggable = !stand.laeuft;
      for (const knopf of foto.zeile.querySelectorAll('button, input')) knopf.disabled = stand.laeuft;
    }
  }

  /** Linke Vorschau. Eine Drehung durch den Nutzer ist gleich zu sehen. */
  function zeigeOriginal(foto, bild) {
    const faktor = Math.min(1, 1200 / Math.max(bild.width, bild.height));
    const flaeche = el('bild-original');
    zeichne(flaeche, bild, Math.round(bild.width * faktor), Math.round(bild.height * faktor), foto.drehung);
    flaeche.hidden = false;
    el('leer-original').hidden = true;
    flaeche.setAttribute('role', 'img');
    flaeche.setAttribute('aria-label', `Original ${foto.name}`);
    el('name-original').textContent = foto.name;
    el('mass-original').textContent = `${bild.width} x ${bild.height} Bildpunkte`
      + (foto.drehung ? `, um ${foto.drehung}° gedreht` : '');
  }

  function leeresOriginal(name, text) {
    el('bild-original').hidden = true;
    el('leer-original').hidden = false;
    el('leer-original').textContent = text;
    el('name-original').textContent = name || '\u00a0';
    el('mass-original').textContent = '\u00a0';
  }

  /** Rechte Vorschau: immer die Datei, die wirklich im Export-Ordner liegt. */
  async function zeigeFertig(foto, meine) {
    const bild = el('bild-fertig');
    let datei = null;
    let leer = foto && foto.zustand === 'fehler' ? 'Nicht bearbeitet' : 'Noch nicht bearbeitet';
    if (foto && foto.ergebnis) {
      try {
        datei = await foto.ergebnis.datei.getFile();
      } catch {
        leer = 'Die fertige Datei liegt nicht mehr im Export-Ordner';
      }
    }
    if (meine !== runde.vorschau) return;
    if (bild.src) URL.revokeObjectURL(bild.src);
    if (datei) bild.src = URL.createObjectURL(datei); else bild.removeAttribute('src');
    bild.hidden = !datei;
    el('leer-fertig').hidden = Boolean(datei);
    el('leer-fertig').textContent = leer;
    el('name-fertig').textContent = datei ? foto.ergebnis.name : '\u00a0';
    el('mass-fertig').textContent = datei
      ? `${groesseInCm(foto.ergebnis.breite, foto.ergebnis.hoehe)}, ${DPI} dpi` : '\u00a0';
  }

  function markiere(foto) {
    if (stand.gezeigt && stand.gezeigt.zeile) stand.gezeigt.zeile.classList.remove('gezeigt');
    stand.gezeigt = foto;
    if (foto) foto.zeile.classList.add('gezeigt');
  }

  /** Zeigt ein Foto aus der Liste auf beiden Seiten. */
  async function zeigeFoto(foto) {
    runde.vorschau += 1;
    const meine = runde.vorschau;
    markiere(foto);
    if (!foto) {
      leeresOriginal('', 'Noch kein Foto geladen');
      await zeigeFertig(null, meine);
      return;
    }
    await zeigeFertig(foto, meine);
    try {
      const bild = await oeffneBild(await leseDatei(foto));
      if (meine === runde.vorschau) zeigeOriginal(foto, bild);
      bild.close();
    } catch {
      if (meine === runde.vorschau) leeresOriginal(foto.name, 'Dieses Foto lässt sich nicht anzeigen');
    }
  }

  function zeigeFortschritt(erledigt, gesamt) {
    const prozent = gesamt ? Math.round(erledigt / gesamt * 100) : 0;
    el('balken-fuellung').style.width = `${prozent}%`;
    el('balken').setAttribute('aria-valuenow', prozent);
    el('anzahl').textContent = `${erledigt} von ${gesamt}`;
  }

  // ---------------------------------------------------------------------
  // 8. Liste der Fotos
  // ---------------------------------------------------------------------

  function zeigeStatus(foto) {
    const zeile = foto.zeile;
    const feld = zeile.querySelector('.status');
    const abgewaehlt = !foto.gewaehlt && !foto.ergebnis;
    zeile.classList.toggle('abgewaehlt', abgewaehlt);
    feld.className = 'status';
    if (abgewaehlt) { feld.textContent = 'abgewählt'; return; }
    switch (foto.zustand) {
      case 'laeuft': feld.textContent = 'wird bearbeitet …'; break;
      case 'fertig':
        feld.textContent = `fertig: ${foto.ergebnis.name}${foto.text ? ` (${foto.text})` : ''}`;
        feld.classList.add('fertig');
        break;
      case 'fehler': feld.textContent = `nicht bearbeitet: ${foto.text}`; feld.classList.add('fehler'); break;
      case 'problem': feld.textContent = `Problem: ${foto.text}`; feld.classList.add('fehler'); break;
      default: feld.textContent = 'wartet';
    }
  }

  function setzeZustand(foto, zustand, text = '') {
    foto.zustand = zustand;
    foto.text = text;
    zeigeStatus(foto);
  }

  const fehlerSatz = (fehler) => (fehler.tipp ? `${fehler.message}. ${fehler.tipp}` : fehler.message);

  function baueZeile(foto) {
    const zeile = neu('li');
    foto.zeile = zeile;

    const griff = neu('button', '⠿', 'griff');
    griff.type = 'button';
    griff.title = 'Mit der Maus ziehen oder mit den Pfeiltasten verschieben';
    griff.setAttribute('aria-label', `${foto.name} verschieben, mit Pfeil hoch und Pfeil runter`);
    griff.addEventListener('keydown', (e) => {
      const schritt = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!schritt) return;
      e.preventDefault();
      const ziel = stand.fotos.indexOf(foto) + schritt;
      if (ziel < 0 || ziel >= stand.fotos.length) return;
      verschiebe(foto, stand.fotos[ziel], schritt > 0);
      griff.focus();
    });

    const haken = neu('input');
    haken.type = 'checkbox';
    haken.checked = true;
    haken.setAttribute('aria-label', `${foto.name} bearbeiten`);
    haken.addEventListener('change', () => {
      foto.gewaehlt = haken.checked;
      zeigeStatus(foto);
      aktualisiere();
    });

    const mini = neu('button', '', 'mini');
    mini.type = 'button';
    mini.setAttribute('aria-label', `${foto.name} in der Vorschau zeigen`);
    mini.addEventListener('click', () => zeigeFoto(foto));

    const text = neu('div', '', 'zeile-text');
    const name = neu('button', foto.name, 'datei');
    name.type = 'button';
    name.addEventListener('click', () => zeigeFoto(foto));
    text.append(name, neu('span', '', 'status'));

    const drehen = neu('button', 'Drehen', 'drehen');
    drehen.type = 'button';
    drehen.title = 'Um 90° nach rechts drehen';
    drehen.setAttribute('aria-label', `${foto.name} um 90 Grad nach rechts drehen`);
    drehen.addEventListener('click', () => {
      foto.drehung = (foto.drehung + 90) % 360;
      mini.className = `mini${foto.drehung ? ` d${foto.drehung}` : ''}`;
      if (foto.ergebnis) { foto.ergebnis = null; setzeZustand(foto, 'wartet'); }
      zeigeFoto(foto);
    });

    zeile.append(haken, griff, mini, text, drehen);
    zeigeStatus(foto);
    return zeile;
  }

  function verschiebe(foto, ziel, danach) {
    if (foto === ziel) return;
    stand.fotos.splice(stand.fotos.indexOf(foto), 1);
    stand.fotos.splice(stand.fotos.indexOf(ziel) + (danach ? 1 : 0), 0, foto);
    if (danach) ziel.zeile.after(foto.zeile); else ziel.zeile.before(foto.zeile);
  }

  /** Verschieben mit der Maus */
  function richteZiehenEin() {
    const liste = el('liste');
    let gezogen = null;
    const fotoZu = (e) => {
      const zeile = e.target.closest('li');
      return stand.fotos.find((f) => f.zeile === zeile);
    };
    const istUntereHaelfte = (e, zeile) => {
      const r = zeile.getBoundingClientRect();
      return e.clientY > r.top + r.height / 2;
    };
    const loescheZiel = () => {
      for (const z of liste.querySelectorAll('.ziel-davor, .ziel-danach')) z.classList.remove('ziel-davor', 'ziel-danach');
    };
    liste.addEventListener('dragstart', (e) => {
      gezogen = fotoZu(e);
      if (!gezogen) return;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', gezogen.name);
      gezogen.zeile.classList.add('gezogen');
    });
    liste.addEventListener('dragover', (e) => {
      const ziel = gezogen && fotoZu(e);
      if (!ziel) return;
      e.preventDefault();
      loescheZiel();
      if (ziel !== gezogen) ziel.zeile.classList.add(istUntereHaelfte(e, ziel.zeile) ? 'ziel-danach' : 'ziel-davor');
    });
    liste.addEventListener('drop', (e) => {
      const ziel = gezogen && fotoZu(e);
      if (!ziel) return;
      e.preventDefault();
      verschiebe(gezogen, ziel, istUntereHaelfte(e, ziel.zeile));
    });
    liste.addEventListener('dragend', () => {
      loescheZiel();
      if (gezogen) gezogen.zeile.classList.remove('gezogen');
      gezogen = null;
    });
  }

  function setzeMini(foto, bild) {
    const faktor = 128 / Math.max(bild.width, bild.height);
    const breite = Math.max(1, Math.round(bild.width * faktor));
    const hoehe = Math.max(1, Math.round(bild.height * faktor));
    const flaeche = neu('canvas');
    flaeche.width = 128;
    flaeche.height = 128;
    const stift = flaeche.getContext('2d');
    stift.imageSmoothingQuality = 'high';
    stift.drawImage(bild, (128 - breite) / 2, (128 - hoehe) / 2, breite, hoehe);
    foto.zeile.querySelector('.mini').replaceChildren(flaeche);
    foto.hatMini = true;
  }

  /** Lädt nacheinander die kleinen Bilder und meldet Probleme schon vor dem Start. */
  async function ladeMinis() {
    runde.laden += 1;
    const meine = runde.laden;
    for (const foto of [...stand.fotos]) {
      if (meine !== runde.laden) return;
      if (foto.hatMini || foto.zustand !== 'wartet') continue;
      try {
        const datei = await leseDatei(foto);
        pruefeArt(new Uint8Array(await datei.slice(0, 16).arrayBuffer()));
        const bild = await oeffneBild(datei);
        if (meine === runde.laden) {
          setzeMini(foto, bild);
          try { pruefeGroesse(bild); } finally { bild.close(); }
        } else {
          bild.close();
        }
      } catch (fehler) {
        if (meine === runde.laden && foto.zustand === 'wartet') setzeZustand(foto, 'problem', fehlerSatz(fehler));
      }
    }
  }

  // ---------------------------------------------------------------------
  // 9. Verarbeitung
  // ---------------------------------------------------------------------

  /** Aufnahmezeit für Fotos, die nicht bearbeitet werden */
  async function holeZeit(foto) {
    if (foto.zeit !== undefined) return foto.zeit;
    try {
      const datei = await leseDatei(foto);
      const exif = suchExif(new Uint8Array(await datei.slice(0, KOPF_BYTES).arrayBuffer()));
      return exif && leseAufnahmezeit(exif);
    } catch {
      return null;
    }
  }

  async function bearbeiteEines(foto, akz) {
    setzeZustand(foto, 'laeuft');
    foto.ergebnis = null;
    foto.zeile.scrollIntoView({ block: 'nearest' });
    runde.vorschau += 1;
    const meine = runde.vorschau;

    let fertig;
    try {
      fertig = await verarbeite(foto);
    } catch (fehler) {
      const grund = fehler instanceof FotoFehler ? fehler : new FotoFehler(erklaere(fehler));
      setzeZustand(foto, 'fehler', fehlerSatz(grund));
      await protokolliere(akz, ['–', `nicht bearbeitet: ${grund.message}`, foto.name, foto.zeit || '–', '–']);
      return;
    }

    const { datei, name, nummer } = await speichereFoto(fertig.blob, akz);
    foto.ergebnis = { datei, name, breite: fertig.breite, hoehe: fertig.hoehe };
    setzeZustand(foto, 'fertig', fertig.warnung);
    await protokolliere(akz, [
      String(nummer).padStart(3, '0'), name, foto.name,
      foto.zeit || 'unbekannt', groesseInCm(fertig.breite, fertig.hoehe),
    ]);
    markiere(foto);
    await zeigeFertig(foto, meine);
  }

  async function starte() {
    if (stand.laeuft) return;
    const auswahl = stand.fotos.filter((f) => f.gewaehlt);
    const schonFertig = auswahl.filter((f) => f.ergebnis).length;
    if (schonFertig && !window.confirm(
      `${mehrzahl(schonFertig)} ${schonFertig === 1 ? 'ist' : 'sind'} schon fertig. `
      + 'Noch einmal mit neuen Nummern speichern?')) return;

    zeigeMeldung('');
    el('ergebnis').hidden = true;
    stand.laeuft = true;
    runde.laden += 1; // kleine Bilder später weiterladen
    aktualisiere();

    const akz = aktenzeichen();
    let erledigt = 0;
    let uhr = 0;
    let anfang = 0;
    const zeigeZeit = () => { el('zeit-bisher').textContent = minutenSekunden(performance.now() - anfang); };

    try {
      if (await stand.export.requestPermission({ mode: 'readwrite' }) !== 'granted') {
        throw new OrdnerFehler('Der Browser hat keine Erlaubnis dafür. Bitte erneut starten und zustimmen.');
      }
      await leseExportStand();
      neuerLogAbschnitt();

      anfang = performance.now();
      uhr = setInterval(zeigeZeit, 250);
      zeigeZeit();
      zeigeFortschritt(0, auswahl.length);
      el('zeit-gesamt').textContent = 'wird berechnet';

      for (const foto of stand.fotos) {
        if (!foto.gewaehlt) {
          await protokolliere(akz, ['–', 'abgewählt', foto.name, await holeZeit(foto) || 'unbekannt', '–']);
          continue;
        }
        await bearbeiteEines(foto, akz);
        erledigt += 1;
        zeigeFortschritt(erledigt, auswahl.length);
        const bisher = performance.now() - anfang;
        el('zeit-gesamt').textContent = minutenSekunden(bisher / erledigt * auswahl.length);
      }
    } catch (fehler) {
      const grund = fehler instanceof OrdnerFehler ? fehler.message : erklaere(fehler);
      zeigeMeldung(`Speichern im Export-Ordner nicht möglich. ${grund} `
        + 'Die Verarbeitung wurde angehalten. Schon fertige Fotos bleiben erhalten.', true);
      for (const foto of stand.fotos) if (foto.zustand === 'laeuft') setzeZustand(foto, 'wartet');
    } finally {
      clearInterval(uhr);
      if (anfang) zeigeZeit();
      if (erledigt === auswahl.length) el('zeit-gesamt').textContent = el('zeit-bisher').textContent;
      stand.laeuft = false;
      el('akz-name').textContent = fotoName(akz, stand.naechsteNummer);
      zeigeErgebnis(auswahl);
      aktualisiere();
      ladeMinis();
    }
  }

  function zeigeErgebnis(auswahl) {
    const fertig = auswahl.filter((f) => f.zustand === 'fertig').length;
    const fehler = auswahl.filter((f) => f.zustand === 'fehler');
    const auffaellig = auswahl.filter((f) => f.text); // Fehler und Fotos ohne Metadaten
    const abgewaehlt = stand.fotos.length - auswahl.length;
    const satz = [`${mehrzahl(fertig)} fertig`];
    if (fehler.length) satz.push(`${fehler.length} nicht bearbeitet`);
    if (abgewaehlt) satz.push(`${abgewaehlt} abgewählt`);
    const feld = el('ergebnis');
    feld.replaceChildren(neu('strong', `${satz.join(', ')}.`));
    if (auffaellig.length) {
      const liste = neu('ul');
      for (const foto of auffaellig) liste.append(neu('li', `${foto.name}: ${foto.text}`));
      feld.append(liste);
    }
    feld.hidden = false;
  }

  // ---------------------------------------------------------------------
  // 10. Bedienung
  // ---------------------------------------------------------------------

  const GLEICHER_ORDNER = 'Input-Ordner und Export-Ordner dürfen nicht derselbe sein. '
    + 'Sonst würden fertige Fotos beim nächsten Mal als Originale geladen. Bitte einen anderen Ordner wählen.';

  async function waehleInput() {
    zeigeFehler('input-fehler', '');
    try {
      const ordner = await waehleOrdner({ id: 'input', mode: 'read' });
      if (!ordner) return;
      if (stand.export && await ordner.isSameEntry(stand.export)) {
        zeigeFehler('input-fehler', GLEICHER_ORDNER);
        return;
      }
      const fotos = await findeFotos(ordner);
      stand.input = ordner;
      stand.fotos = fotos;
      stand.gezeigt = null;
      zeigeStand('input-stand', `${ordner.name}, ${mehrzahl(fotos.length)}`);
      if (!fotos.length) {
        zeigeFehler('input-fehler', 'In diesem Ordner liegen keine JPG-Dateien. Bitte einen anderen Ordner wählen.');
      }
      el('liste').replaceChildren(...fotos.map(baueZeile));
      el('liste').hidden = !fotos.length;
      el('ergebnis').hidden = true;
      zeigeMeldung('');
      zeigeFortschritt(0, fotos.length);
      el('zeit-bisher').textContent = '00:00';
      el('zeit-gesamt').textContent = '–';
      aktualisiere();
      await zeigeFoto(fotos[0] || null);
      ladeMinis();
    } catch (fehler) {
      zeigeFehler('input-fehler', `Der Ordner lässt sich nicht öffnen. ${erklaere(fehler)}`);
    }
  }

  /** Setzt den Export-Ordner. Liefert false, wenn er nicht erlaubt ist. */
  async function uebernimmExport(ordner, zusatz = '') {
    if (stand.input && await ordner.isSameEntry(stand.input)) return false;
    stand.export = ordner;
    zeigeStand('export-stand', ordner.name + zusatz);
    await aktualisiereExport();
    aktualisiere();
    return true;
  }

  async function waehleExport() {
    zeigeFehler('export-fehler', '');
    try {
      const ordner = await waehleOrdner({ id: 'export', mode: 'readwrite' });
      if (ordner && !await uebernimmExport(ordner)) zeigeFehler('export-fehler', GLEICHER_ORDNER);
    } catch (fehler) {
      zeigeFehler('export-fehler', `Der Ordner lässt sich nicht öffnen. ${erklaere(fehler)}`);
    }
  }

  function oeffneOrdnerFenster() {
    const vorschlag = zielordnerVorschlag();
    el('ordner-name').value = vorschlag;
    el('ordner-erklaerung').textContent = vorschlag
      ? `Danach öffnet sich die Ordnerauswahl beim Input-Ordner „${stand.input.name}“. `
        + `Gehe dort eine Ebene höher und bestätige. Der neue Ordner liegt dann direkt neben „${stand.input.name}“.`
      : 'Danach wählst du den Ort. Der neue Ordner wird dort angelegt.';
    zeigeFehler('ordner-fehler', '');
    el('ordner-fenster').showModal();
    el('ordner-name').select();
  }

  /**
   * Prüft, ob der Ort direkt über dem Input-Ordner liegt. Dann liegt der Zielordner daneben.
   * Einen anderen Ort darf der Nutzer nach einer Rückfrage trotzdem nehmen.
   */
  async function ortPasst(ort) {
    if (!zielordnerVorschlag()) return true;
    const name = stand.input.name;
    const weg = await ort.resolve(stand.input); // Weg vom Ort zum Input-Ordner, null wenn er woanders liegt
    if (weg && weg.length === 1) return true;
    if (weg && weg.length === 0) {
      zeigeFehler('ordner-fehler', `Das ist der Input-Ordner „${name}“ selbst. `
        + 'Bitte noch einmal auf den Knopf klicken und in der Ordnerauswahl eine Ebene höher gehen.');
      return false;
    }
    return window.confirm(`Der Ort „${ort.name}“ liegt nicht direkt über dem Input-Ordner. `
      + `Der neue Ordner liegt dann nicht neben „${name}“. Trotzdem hier anlegen?`);
  }

  async function erstelleOrdner() {
    const name = saubererOrdnername(el('ordner-name').value);
    el('ordner-name').value = name;
    zeigeFehler('ordner-fehler', '');
    if (!name) {
      zeigeFehler('ordner-fehler', 'Bitte einen Namen eingeben.');
      return;
    }
    try {
      const optionen = { id: 'export', mode: 'readwrite' };
      if (zielordnerVorschlag()) optionen.startIn = stand.input;
      const ort = await waehleOrdner(optionen);
      if (!ort || !await ortPasst(ort)) return;
      let ordner;
      let zusatz = ' (neu erstellt)';
      try {
        ordner = await ort.getDirectoryHandle(name);
        zusatz = ' (gab es schon, wird weiter benutzt)';
      } catch (fehler) {
        if (fehler.name !== 'NotFoundError') throw fehler;
        ordner = await ort.getDirectoryHandle(name, { create: true });
      }
      if (await uebernimmExport(ordner, zusatz)) el('ordner-fenster').close();
      else zeigeFehler('ordner-fehler', GLEICHER_ORDNER);
    } catch (fehler) {
      zeigeFehler('ordner-fehler', fehler.name === 'TypeMismatchError'
        ? 'Dort gibt es schon eine Datei mit diesem Namen. Bitte einen anderen Namen eingeben.'
        : `Der Ordner lässt sich nicht erstellen. ${erklaere(fehler)}`);
    }
  }

  function richteEin() {
    zeigeStand('input-stand', '');
    zeigeStand('export-stand', '');
    aktualisiere();

    if (!('showDirectoryPicker' in window)) {
      el('browser-hinweis').hidden = false;
      for (const id of ['akz', 'input-waehlen', 'export-waehlen', 'export-neu']) el(id).disabled = true;
      el('start-hinweis').textContent = '';
      return;
    }

    let warten = 0;
    el('akz').addEventListener('input', () => {
      const akz = aktenzeichen();
      el('akz-name').textContent = akz ? fotoName(akz, 1) : '–';
      aktualisiere();
      clearTimeout(warten);
      warten = setTimeout(aktualisiereExport, 250);
    });
    el('input-waehlen').addEventListener('click', waehleInput);
    el('export-waehlen').addEventListener('click', waehleExport);
    el('export-neu').addEventListener('click', oeffneOrdnerFenster);
    el('ordner-abbrechen').addEventListener('click', () => el('ordner-fenster').close());
    el('ordner-form').addEventListener('submit', (e) => { e.preventDefault(); erstelleOrdner(); });
    el('start').addEventListener('click', starte);
    richteZiehenEin();

    // Beim Schließen während der Verarbeitung nachfragen
    window.addEventListener('beforeunload', (e) => { if (stand.laeuft) e.preventDefault(); });
  }

  richteEin();
})();
