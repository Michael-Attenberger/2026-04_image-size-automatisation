# SPEC: Fotos für Gutachten auf 13 cm bringen

Stand: 30.12.2026

## 1. Zweck

Gutachten enthalten viele Fotos. Gerichte und andere öffentliche Einrichtungen geben die Größe vor: Querformat-Fotos sind 13 cm breit, Hochformat-Fotos 13 cm hoch. Das Gutachten wird in Microsoft Word geschrieben und als PDF verschickt.

Heute verkleinert ein PowerShell-Skript die Fotos. Künftig übernimmt das eine Webseite direkt im Browser. Der Nutzer wählt den Ordner mit den Originalen und den Ordner für die fertigen Fotos, gibt das Aktenzeichen ein und bekommt fertige JPG-Dateien. Diese haben in Word sofort die richtige Größe. Eine Liste hält fest, welches Original zu welcher neuen Datei gehört.

## 2. Nutzer

- **Hauptnutzer:** ein Gutachter, der 20 bis 100 Fotos pro Gutachten bearbeitet.
- **Weitere Nutzer:** andere Gutachter, die die Seite als Ordner erhalten. Sie kennen das Projekt nicht und brauchen eine kurze Hilfe.
- Alle arbeiten am eigenen Computer. Programmierkenntnisse sind nicht nötig.

## 3. Funktionen

### MUSS

| Nr. | Funktion |
|---|---|
| M1 | **Input-Ordner wählen:** Die Seite lädt alle JPG-Dateien aus diesem Ordner und zeigt die Anzahl an. |
| M2 | **Aktenzeichen eingeben:** Ohne Aktenzeichen startet die Verarbeitung nicht. |
| M3 | **Querformat:** Das Foto wird 13 cm breit. Die Höhe folgt aus dem Seitenverhältnis. Quadratische Fotos zählen als Querformat. |
| M4 | **Hochformat:** Das Foto wird 13 cm hoch. Die Breite folgt aus dem Seitenverhältnis und darf kleiner als 13 cm sein, zum Beispiel 8,7 cm. |
| M5 | **Ganzes Foto:** Nichts wird abgeschnitten, verzerrt oder mit einem Rand ergänzt. |
| M6 | **Auflösung:** 300 dpi. Die Angabe steht in der Datei, damit Word die richtige Größe übernimmt. |
| M7 | **Richtige Lage:** Die Seite beachtet die Drehung, die die Kamera im Foto gespeichert hat. |
| M8 | **Metadaten übertragen:** Alle Angaben, die die Kamera ins Foto schreibt, stehen auch in der fertigen Datei. Dazu gehören Aufnahmetag, Uhrzeit und Standort (Geodaten). |
| M9 | **Dateiname:** Aktenzeichen und laufende Nummer, zum Beispiel `2026-045_Bild_001.jpg`. |
| M10 | **Export-Ordner wählen:** Die fertigen Fotos und die Zuordnungsliste kommen in diesen Ordner. Vorhandene Fotos werden nie überschrieben. |
| M11 | **Fortschritt:** Ein Balken zeigt, wie weit die Verarbeitung ist. Dazu stehen als Zahlen: fertige Fotos („12 von 48“), geschätzte Gesamtdauer und bisherige Bearbeitungszeit. |
| M12 | **Fehler:** Ein fehlerhaftes Foto stoppt die anderen nicht. Am Ende steht, welche Fotos nicht bearbeitet wurden und warum. |
| M13 | **Hilfe:** Eine kurze Anleitung auf der Seite erklärt die Schritte und das Einfügen in Word. |
| M14 | **Zuordnungsliste:** Die Seite schreibt eine Markdown-Datei als Log. Sie zeigt zu jeder neuen Datei den Namen des Originals. Auch abgewählte und fehlerhafte Fotos stehen darin. |
| M15 | **Vorschau:** Links steht das Original, rechts das fertige, gespeicherte Foto. |
| M16 | **Neuen Export-Ordner erstellen:** Gibt es den Export-Ordner noch nicht, legt der Nutzer ihn direkt auf der Seite an. |
| M17 | **Log-Vorschau:** Die Seite zeigt den Namen und den Inhalt der Zuordnungsliste an. |
| M18 | **Fotos abwählen:** Die Liste zeigt zu jedem Foto ein kleines Bild und ein Kästchen. Nur Fotos mit Häkchen werden bearbeitet. |
| M19 | **Zielordner vorschlagen:** Beim Export-Ordner schlägt die Seite einen Namen vor: den Namen des Input-Ordners mit dem Zusatz `-verkleinert`. Aus `118_PANA` wird `118_PANA-verkleinert`. |
| M20 | **Verzeichnis vorschlagen:** Die Seite schlägt auch den Ort des Zielordners vor. Er liegt parallel zum Input-Ordner auf der gleichen Ebene. |

### SOLL

| Nr. | Funktion |
|---|---|
| S1 | **Drehen:** Ein Klick dreht ein Foto um 90 Grad. |
| S2 | **Reihenfolge:** Fotos lassen sich mit der Maus verschieben. Die laufende Nummer folgt der neuen Reihenfolge. |

### Bewusst nicht

- Kein Start von PowerShell-Skripten. Der Browser macht die Arbeit selbst.
- Keine Word- oder PDF-Datei erzeugen.
- Keine Bildbearbeitung wie Helligkeit, Farbe oder Zuschneiden. Der Bildinhalt bleibt unverändert.
- Keine Bildunterschriften.
- Keine RAW-Dateien (RW2) und keine Videos.
- Keine Anmeldung, kein Server, keine Cloud.
- Keine Bedienung am Handy.

## 4. Daten

### Eingang

- JPG-Dateien der Panasonic DMC-LX15. JPG-Dateien anderer Kameras dürfen geladen werden, geprüft wird aber nur mit der LX15.
- Aktenzeichen als Text.
- Input-Ordner: Die Seite liest nur JPG-Dateien, die direkt darin liegen (`.jpg` und `.jpeg`, groß oder klein geschrieben). Andere Dateien und Unterordner beachtet sie nicht.

### Ausgang: Fotos

JPG-Dateien mit 300 dpi und einer JPG-Qualität von 90 %.

| Foto | Größe im Gutachten | Bildpunkte |
|---|---|---|
| Querformat 3:2 (Standard der LX15) | 13 x 8,7 cm | 1535 x 1023 |
| Hochformat 2:3 | 8,7 x 13 cm | 1023 x 1535 |
| Querformat 4:3 | 13 x 9,8 cm | 1535 x 1151 |
| Querformat 16:9 | 13 x 7,3 cm | 1535 x 863 |

### Ausgang: Metadaten

Die Seite überträgt den kompletten Block mit den Kameradaten (EXIF) aus dem Original:

- **Zeit:** Aufnahmetag und Uhrzeit, mit Zeitzone, falls vorhanden
- **Standort:** alle Geodaten, zum Beispiel Breitengrad, Längengrad und Höhe
- **Kamera:** Hersteller, Modell und Objektiv
- **Aufnahme:** Belichtungszeit, Blende, ISO, Brennweite, Blitz und Weißabgleich
- **Herstellerdaten:** der eigene Datenbereich von Panasonic

Nur diese technischen Angaben passt die Seite an, weil sie sonst nicht mehr stimmen: Auflösung (dpi), Bildgröße in Bildpunkten, Drehung und das eingebettete Mini-Vorschaubild.

Die Seite ergänzt oder schätzt keine Angaben. Hat das Original keinen Standort, hat auch die fertige Datei keinen.

### Ausgang: Zuordnungsliste

Eine Markdown-Datei pro Aktenzeichen im Export-Ordner, zum Beispiel `12-O-345-25_Zuordnung.md`. So sieht sie aus:

```markdown
# Zuordnung der Fotos: 12 O 345/25

## Durchgang vom 30.12.2026, 14:05 Uhr

Input-Ordner: 118_PANA

| Nr. | Neue Datei | Original-Datei | Aufgenommen am | Größe |
|---|---|---|---|---|
| 001 | 12-O-345-25_Bild_001.jpg | P1000123.JPG | 14.03.2026, 10:22:05 | 13,0 x 8,7 cm |
| – | abgewählt | P1000124.JPG | 14.03.2026, 10:23:41 | – |
| 002 | 12-O-345-25_Bild_002.jpg | P1000125.JPG | 14.03.2026, 10:25:12 | 8,7 x 13,0 cm |
| – | nicht bearbeitet: Datei beschädigt | P1000126.JPG | – | – |
```

- Jedes Foto aus dem Input-Ordner bekommt genau eine Zeile, in der Reihenfolge der Liste auf der Seite.
- Abgewählte Fotos sind mit „abgewählt“ markiert. Sie haben keine Nummer und keine Größe, aber den Aufnahmezeitpunkt.
- Die Liste wird nach jedem Foto ergänzt. So stimmt sie auch, wenn die Verarbeitung abbricht.
- Bei einem weiteren Durchgang zum selben Aktenzeichen kommt ein neuer Abschnitt dazu. Alte Einträge bleiben stehen.
- Fehlt das Aufnahmedatum im Original, steht dort „unbekannt“.

### Regeln

- **Zwei verschiedene Ordner:** Input-Ordner und Export-Ordner dürfen nicht derselbe sein. Sonst würden fertige Fotos beim nächsten Mal als Originale geladen.
- **Vorschlag für den Zielordner:** Der Name besteht aus dem Namen des Input-Ordners und dem Zusatz `-verkleinert`. Wählt der Nutzer einen anderen Input-Ordner, ändert sich der Vorschlag mit. Ein schon gewählter Export-Ordner bleibt dabei gewählt. Ist der Input-Ordner ein ganzes Laufwerk, gibt es keinen Vorschlag, weil daneben kein Platz ist.
- **Vorschlag für das Verzeichnis:** Der Zielordner liegt direkt neben dem Input-Ordner, zum Beispiel:

  ```text
  Gutachten-Test
  ├── 118_PANA               (Input-Ordner)
  └── 118_PANA-verkleinert   (Export-Ordner)
  ```

- **Anderer Ort:** Der Vorschlag ist nicht bindend. Wählt der Nutzer einen anderen Ort, fragt die Seite nach, bevor sie den Ordner dort anlegt. Wählt er den Input-Ordner selbst, legt die Seite nichts an und bittet ihn, eine Ebene höher zu gehen.
- **Neuer Ordner:** Der Nutzer kann den vorgeschlagenen Namen ändern. Ist noch kein Input-Ordner gewählt, tippt er den Namen selbst ein. Gibt es den Ordner schon, wird er benutzt, und die Seite weist darauf hin.
- **Auswahl:** Nach dem Laden sind alle Fotos ausgewählt. Abgewählte Fotos werden nicht gespeichert und bekommen keine Nummer. Die Nummern bleiben ohne Lücke. In der Zuordnungsliste stehen sie als „abgewählt“.
- **Reihenfolge:** Zuerst gilt die Reihenfolge der Original-Dateinamen.
- **Nummer:** Dreistellig ab 001. Gibt es im Export-Ordner schon Dateien zu diesem Aktenzeichen, zählt die Seite nach der höchsten Nummer weiter.
- **Aktenzeichen im Dateinamen:** Leerzeichen und unerlaubte Zeichen (`/ \ : * ? " < > |`) werden zu einem Bindestrich. Aus `12 O 345/25` wird `12-O-345-25_Bild_001.jpg`.
- **Zu kleine Fotos:** Hat die lange Seite weniger als 1535 Bildpunkte, wird das Foto nicht bearbeitet. Die Seite meldet es.

### Datenschutz

- Die Fotos verlassen den Computer nicht.
- Die Seite speichert weder Fotos noch Aktenzeichen im Browser. Nach dem Schließen bleiben nur die fertigen Fotos und die Zuordnungsliste im Export-Ordner.
- Die Originale werden nur gelesen, nie verändert. Für den Input-Ordner fragt die Seite nur eine Leseerlaubnis ab.
- Die fertigen Fotos enthalten auch den Standort, falls er im Original steht. Wer eine JPG-Datei weitergibt, gibt den Standort mit weiter. Die Hilfe weist darauf hin.

## 5. Oberfläche

Eine einzige Seite in deutscher Sprache, von oben nach unten:

1. **Aktenzeichen:** Eingabefeld ganz oben, darunter ein Beispiel für den Dateinamen
2. **Ordner:** links der Input-Ordner, rechts der Export-Ordner
3. **Start:** Knopf „Fotos bearbeiten“
4. **Vorschau:** links das Original, rechts das fertige Foto
5. **Fortschritt:** Balken mit Zahlen, direkt unter der Vorschau
6. **Liste der Fotos:** Kästchen, kleines Bild, Name und Status, am Ende die Anzahl der fertigen Fotos und die Fehler
7. **Unterer Bereich:** links die Hilfe, rechts daneben das Log mit Vorschau

```text
+------------------------------------------------------------+
|  Aktenzeichen: [12 O 345/25]                               |
|  Beispiel: 12-O-345-25_Bild_001.jpg                        |
+-----------------------------+------------------------------+
|  INPUT-ORDNER               |  EXPORT-ORDNER               |
|  [Ordner wählen]            |  [Ordner wählen]             |
|                             |  [Neuen Ordner erstellen]    |
|  118_PANA, 48 Fotos         |  118_PANA-verkleinert        |
+-----------------------------+------------------------------+
|                     [Fotos bearbeiten]                     |
+-----------------------------+------------------------------+
|  ORIGINAL                   |  FERTIGES FOTO               |
|                             |                              |
|        (Vorschau)           |         (Vorschau)           |
|                             |                              |
|  P1000123.JPG               |  12-O-345-25_Bild_001.jpg    |
|  5472 x 3648 Bildpunkte     |  13,0 x 8,7 cm, 300 dpi      |
+-----------------------------+------------------------------+
|  [##########------------------------------]  12 von 47     |
|  Bearbeitungszeit: 00:15    Geschätzte Gesamtdauer: 01:00  |
+------------------------------------------------------------+
|  FOTOS: 47 von 48 ausgewählt                               |
|  [x] (Bild) P1000123.JPG   fertig                          |
|  [ ] (Bild) P1000124.JPG   abgewählt                       |
|  [x] (Bild) P1000125.JPG   fertig                          |
+--------------------+---------------------------------------+
|  HILFE             |  LOG: 12-O-345-25_Zuordnung.md        |
|                    |                                       |
|  1. Aktenzeichen   |  Nr.  Neue Datei        Original      |
|  2. Ordner wählen  |  001  ..._Bild_001.jpg  P1000123.JPG  |
|  3. Bearbeiten     |  –    abgewählt         P1000124.JPG  |
|  4. In Word        |  002  ..._Bild_002.jpg  P1000125.JPG  |
+--------------------+---------------------------------------+
```

Neuen Export-Ordner erstellen:

1. Sobald der Input-Ordner gewählt ist, zeigt die Seite beim Export-Ordner den Vorschlag an, zum Beispiel „Vorschlag: 118_PANA-verkleinert, neben dem Ordner 118_PANA“.
2. Der Nutzer klickt auf „Neuen Ordner erstellen“. Der vorgeschlagene Name ist schon eingetragen, er bestätigt oder ändert ihn.
3. Die Ordnerauswahl öffnet sich beim Input-Ordner. Der Nutzer geht eine Ebene höher und bestätigt diesen Ort. Das Fenster davor erklärt diesen Schritt.
4. Die Seite prüft, ob der gewählte Ort direkt über dem Input-Ordner liegt.
5. Die Seite legt den Ordner an und übernimmt ihn sofort als Export-Ordner.

Vorschau:

- Während der Verarbeitung zeigt sie das Foto, das gerade fertig geworden ist.
- Ein Klick auf ein Foto in der Liste zeigt dieses Foto auf beiden Seiten.
- Rechts steht immer die tatsächlich gespeicherte Datei. Ist das Foto noch nicht bearbeitet, steht dort „Noch nicht bearbeitet“.
- Beide Bilder werden in der Vorschau gleich groß gezeigt, damit man sie gut vergleichen kann.

Liste der Fotos:

- Ein Klick auf das Kästchen wählt ein Foto ab oder wieder an. Ein Klick auf das Bild oder den Namen zeigt es in der Vorschau.
- Über der Liste steht, wie viele Fotos ausgewählt sind.
- Während der Verarbeitung lässt sich die Auswahl nicht ändern.

Fortschritt:

- Es zählen nur die ausgewählten Fotos.
- Zeiten stehen in Minuten und Sekunden, zum Beispiel `01:25`.
- Die Bearbeitungszeit zählt ab dem Start der Verarbeitung und bleibt am Ende stehen.
- Die Gesamtdauer wird aus der durchschnittlichen Zeit der fertigen Fotos geschätzt und nach jedem Foto angepasst. Bis zum ersten fertigen Foto steht dort „wird berechnet“.

Log:

- Oben steht der Dateiname, darunter der Inhalt als lesbare Tabelle mit allen Spalten der Zuordnungsliste.
- Die Vorschau wächst mit jedem Foto mit. Lange Listen lassen sich im Log-Bereich scrollen.
- Gibt es im Export-Ordner schon eine Liste zu diesem Aktenzeichen, wird sie sofort angezeigt. Sonst steht dort „Noch kein Log vorhanden“.
- Das Log ist breiter als die Hilfe, weil die Tabelle mehr Platz braucht.

Weitere Vorgaben:

- Der Start-Knopf ist erst aktiv, wenn das Aktenzeichen eingetragen, ein Export-Ordner gewählt und mindestens ein Foto ausgewählt ist.
- Meldungen stehen in einfacher Sprache und sagen, was zu tun ist.
- Fehler sind am Text erkennbar, nicht nur an der Farbe.

## 6. Technik und Grenzen

### Technik

- Nur HTML, CSS und JavaScript, keine externen Bibliotheken.
- Drei Dateien: `index.html`, `style.css` und `app.js`. Start per Doppelklick auf `index.html`, ohne Installation und ohne Internet.
- Läuft auf Windows und Mac mit aktuellem Chrome oder Edge.
- Die Fotos und die kleinen Bilder der Liste werden nacheinander verarbeitet, damit der Arbeitsspeicher bei 100 Fotos reicht.
- Beim Verkleinern im Browser gehen Metadaten und dpi-Angabe verloren. Die Seite muss beides selbst wieder in die Datei schreiben:
  - Den EXIF-Block vollständig aus dem Original übernehmen, mit Geodaten und Herstellerdaten
  - 300 dpi an beiden Stellen eintragen, im JPG-Kopf (JFIF) und in den Metadaten (EXIF)
  - Drehung in den Metadaten auf „normal“ setzen, sonst wird das Foto doppelt gedreht
  - Bildgröße in den Metadaten anpassen und das alte Mini-Vorschaubild entfernen
- Keine Passwörter oder Schlüssel in den Dateien.

### Grenzen

- **Safari und Firefox** können nicht direkt in einen gewählten Ordner speichern und dort keinen Ordner anlegen. Die Seite zeigt dort einen Hinweis, Chrome oder Edge zu benutzen.
- **Ordner:** Der Browser fragt nach der Erlaubnis zum Lesen und zum Speichern. Manche Systemordner sperrt er, deshalb empfiehlt die Hilfe eigene Unterordner. Nach dem Neuladen der Seite müssen beide Ordner neu gewählt werden.
- **Ort des Zielordners:** Der Browser gibt keinen Zugriff auf den Ordner über dem Input-Ordner. Die Seite kann den Zielordner deshalb nicht allein anlegen, der Nutzer muss den Ort einmal bestätigen.
- **Gesperrte Orte:** Liegt der Input-Ordner direkt auf dem Desktop oder direkt in „Dokumente“, kann der Browser diesen Ort sperren. Die Hilfe empfiehlt deshalb einen eigenen Ordner pro Gutachten, in dem der Input-Ordner liegt.
- **Pfad der Ordner:** Der Browser verrät der Seite nur den Namen eines Ordners, nicht den ganzen Pfad. Die Kamera kann Dateinamen nach längerer Zeit erneut vergeben. Deshalb stehen in der Zuordnungsliste auch der Name des Input-Ordners und der Aufnahmezeitpunkt.
- **Schmale Spalten in Word:** Ist der Platz im Dokument schmaler als 13 cm, verkleinert Word das Foto.
- **Bildqualität in Word:** Word kann Fotos beim Speichern und beim PDF-Export stärker komprimieren. Die Hilfe erklärt, wie man das ausschaltet.

## 7. Abnahmekriterien

Geprüft wird mit echten Fotos der LX15.

| Nr. | Prüfung | Erwartetes Ergebnis | Gehört zu |
|---|---|---|---|
| A1 | Querformat-Foto (3:2) in Word unter Windows und auf dem Mac einfügen | Word zeigt ohne Nacharbeit 13 cm Breite und rund 8,7 cm Höhe | M3, M6 |
| A2 | Hochformat-Foto in Word einfügen | Foto steht aufrecht, 13 cm hoch und rund 8,7 cm breit | M4, M7 |
| A3 | Fertiges Foto mit dem Original vergleichen | Gleicher Bildausschnitt, keine Verzerrung, kein Rand | M5 |
| A4 | Metadaten von Original und fertiger Datei mit einem EXIF-Anzeigeprogramm vergleichen | Alle Angaben sind gleich, auch Aufnahmetag und Uhrzeit. Nur dpi, Bildgröße, Drehung und Mini-Vorschaubild sind angepasst | M6, M8 |
| A5 | Aktenzeichen `12 O 345/25` eingeben und einen Input-Ordner mit 3 Fotos bearbeiten | `12-O-345-25_Bild_001.jpg` bis `_003.jpg` | M9 |
| A6 | Danach einen anderen Input-Ordner mit 2 Fotos wählen, Export-Ordner und Aktenzeichen bleiben gleich | Neue Dateien `_004` und `_005`, die alten sind unverändert | M10 |
| A7 | 100 Fotos in einem Durchgang verarbeiten | 100 fertige Dateien, kein Absturz | M1 |
| A8 | Eine beschädigte Datei zwischen gute Fotos mischen | Alle guten Fotos sind fertig, die beschädigte Datei wird mit Grund genannt | M12 |
| A9 | Nacheinander Input-Ordner, Export-Ordner und Aktenzeichen weglassen, dann alle Fotos abwählen | Der Start-Knopf ist jedes Mal nicht aktiv | M1, M2, M10, M18 |
| A10 | Internet ausschalten und Fotos verarbeiten | Alles funktioniert wie vorher | Datenschutz |
| A11 | Originale vor und nach der Verarbeitung vergleichen | Dateien sind unverändert | Datenschutz |
| A12 | Ein anderer Gutachter nutzt die Seite nur mit der Hilfe | Er bekommt seine Fotos ohne Rückfrage in Word | M13 |
| A13 | Ein Foto drehen und eines verschieben | Drehung und Nummern stimmen | S1, S2 |
| A14 | Zuordnungsliste nach A5 und A6 öffnen | Eine Datei mit zwei Abschnitten und 5 Einträgen, jedes Original steht bei der richtigen neuen Datei | M14 |
| A15 | Zuordnungsliste nach A8 öffnen | Die beschädigte Datei steht mit Grund in der Liste | M12, M14 |
| A16 | Seite mitten in der Verarbeitung schließen | Alle bis dahin gespeicherten Fotos stehen in der Liste | M14 |
| A17 | Ein fertiges Foto in der Liste anklicken | Links steht das Original, rechts das fertige Foto, mit Namen und Größe | M15 |
| A18 | Verarbeitung von 50 Fotos beobachten | Der Balken wächst mit jedem Foto. Anzahl, Bearbeitungszeit und Gesamtdauer sind als Zahlen sichtbar. Am Ende steht der Balken auf 100 % | M11 |
| A19 | Input-Ordner mit JPG, RW2, Video und einem Unterordner wählen | Nur die JPG-Dateien direkt im Ordner werden geladen, die Anzahl stimmt | M1 |
| A20 | Neuen Export-Ordner auf der Seite erstellen, unter Windows und auf dem Mac | Der Ordner ist am gewählten Ort vorhanden, und die fertigen Fotos liegen darin | M10, M16 |
| A21 | Denselben Ordner als Input und Export wählen | Die Seite lehnt ab und erklärt den Grund | M1, M10 |
| A22 | Log-Vorschau während und nach der Verarbeitung ansehen und mit der Datei vergleichen | Die Vorschau wächst mit jedem Foto und zeigt denselben Inhalt wie die Datei | M17 |
| A23 | Seite neu laden, denselben Export-Ordner und dasselbe Aktenzeichen wählen | Das vorhandene Log wird angezeigt | M17 |
| A24 | Bei 5 Fotos das zweite abwählen und die Verarbeitung starten | 4 fertige Dateien mit den Nummern 001 bis 004. Das abgewählte Foto fehlt im Export-Ordner und steht in der Zuordnungsliste als „abgewählt“ | M14, M18 |
| A25 | Ein Foto mit Standort und ein Foto ohne Standort bearbeiten | Beim ersten stehen dieselben Geodaten in der fertigen Datei, beim zweiten keine | M8 |
| A26 | Input-Ordner `118_PANA` wählen und „Neuen Ordner erstellen“ klicken, danach mit dem Input-Ordner `119_PANA` wiederholen | Vorgeschlagen wird `118_PANA-verkleinert`, danach `119_PANA-verkleinert`. Der Name lässt sich vor dem Erstellen ändern | M19 |
| A27 | Zielordner mit dem Vorschlag erstellen, unter Windows und auf dem Mac | Die Auswahl öffnet sich beim Input-Ordner. Danach liegt `118_PANA-verkleinert` direkt neben `118_PANA` | M20 |
| A28 | Beim Erstellen einen anderen Ort wählen, danach den Input-Ordner selbst | Beim anderen Ort fragt die Seite nach. Beim Input-Ordner legt sie nichts an und erklärt, was zu tun ist | M20 |

Die Seite ist abgenommen, wenn alle Prüfungen außer A13 erfüllt sind. A13 gilt, sobald die SOLL-Funktionen gebaut sind.
