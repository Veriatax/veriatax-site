# Gemeinsame Bausteine der Website

Teile, die auf vielen Seiten gleich sind, stehen nur noch an einer Stelle: in `_src/build.mjs`.
Das Skript schreibt sie in alle Seiten. Die Seiten bleiben normales HTML und funktionieren genau wie vorher.

Der Ordner `_src` wird nicht veröffentlicht. GitHub Pages lässt Ordner mit Unterstrich am Anfang weg.

## So ändert man einen gemeinsamen Teil

1. In `_src/build.mjs` ändern, zum Beispiel einen Link in `SOCIAL` oder einen Text in `TEXTE`.
2. Im Ordner der Website ausführen:

   ```
   node _src/build.mjs
   ```

3. Die geänderten Seiten committen.

Prüfen, ob alle Seiten aktuell sind (ändert nichts, meldet nur):

```
node _src/build.mjs --check
```

Dafür braucht man nur Node.js (ab Version 18), keine Pakete.

## Wo die Bausteine stehen

In den Seiten steht jeder Baustein zwischen zwei Markierungen:

```html
<!-- gemeinsam:fusszeile -->
… schreibt das Skript …
<!-- /gemeinsam:fusszeile -->
```

In CSS und JavaScript sehen die Markierungen so aus: `/* gemeinsam:name */`.

**Zwischen den Markierungen nichts von Hand ändern.** Beim nächsten Lauf wird es überschrieben.
Alles außerhalb gehört der Seite selbst und wird nie angefasst.

| Baustein | Inhalt | Seiten |
|---|---|---|
| `navigation` | Kopfleiste mit Logo, Menü und Sprachknopf | alle (Startseite mit Schalter `startseite`) |
| `fusszeile` | Fußzeile mit Rechtlichem und Social-Links | alle Unterseiten (404: `ohne-social flach`) |
| `fusszeile-css` | Aussehen der Fußzeile | alle Unterseiten |
| `menue-css` | Handy-Menü wie auf der Startseite | alle Unterseiten |
| `bewegung-css` | keine Animationen, wenn im System „Bewegung reduzieren“ an ist | alle Unterseiten (direkt nach `menue-css`) |
| `sprunglink-css` | „Zum Inhalt springen“ | alle Unterseiten |
| `schriften` | Schriften Rajdhani und Exo 2 (variabel, eine Datei für alle Stärken) vom eigenen Server | alle Unterseiten und `css/style.css` |
| `schriften-vorladen` | die zwei wichtigsten Schriftdateien früh laden | alle Seiten |
| `texte` | gemeinsame deutsche und englische Texte (Menü, Fußzeile) | alle Unterseiten |
| `statistik` | GoatCounter | alle Seiten |

Schalter stehen hinter dem Namen, zum Beispiel `<!-- gemeinsam:fusszeile ohne-social flach -->`.

Die Startseite holt ihre Texte weiter aus `js/i18n.js`. Das Jahr in der Fußzeile setzt das Skript bei jedem Lauf neu.

Versionsnummern wie `css/style.css?v=…` setzt das Skript selbst: Sie sind ein Prüfwert des Dateiinhalts und ändern sich nur, wenn sich die Datei ändert. Nicht von Hand ändern.

Weitere Bausteine für die Musik: `musik-startseite` (Startseite), `musik-texte de`/`musik-texte en` (in `js/i18n.js`) und `zahlen` („Über uns“).

## Musik

Alle Songs stehen in `_src/musik.json`. Daraus erzeugt das Skript:

- jede Songseite unter `music/<slug>/` (Vorlage: `_src/vorlagen/musik-song.html`),
- die Übersicht `music/` (Vorlage: `_src/vorlagen/musik-uebersicht.html`),
- den Musikbereich der Startseite (die zwei neuesten groß, die nächsten vier klein, dazu „Alle Releases ansehen“),
- die Liste „Mehr von Veriatax“ auf jeder Songseite,
- die Zahl der Releases in „Über uns“,
- die ganze `sitemap.xml`.

**Songseiten, Übersicht und Sitemap nicht von Hand ändern**, sondern `musik.json` oder die Vorlagen.

### Neuen Song hinzufügen

1. Bilder aus dem Original-Cover erzeugen (Python 3 mit Pillow und numpy):

   ```
   python3 _src/bilder.py <slug> <cover-datei>
   ```

   Das schreibt `images/<slug>.jpg` (600 px, für Suchmaschinen), `images/<slug>.webp` (600 px, Songseite),
   `images/<slug>-400.webp` (Karten auf Start- und Musikseite), `images/thumbs/<slug>.webp` (144 px)
   und `images/share/<slug>.jpg` (1200 × 630, Vorschau beim Teilen). Der Build meldet, wenn eines fehlt.
2. In `_src/musik.json` einen Eintrag ergänzen. Die Reihenfolge in der Datei ist egal, sortiert wird nach Datum:

   ```json
   {
     "slug": "neuer-song",
     "titel": "Neuer Song",
     "titelZusatz": "Melodic House",
     "datum": "2026-12-12",
     "genre": { "de": "Melodic House", "en": "Melodic House" },
     "text": { "de": "Beschreibung …", "en": "Description …" },
     "spotify": "https://open.spotify.com/track/…",
     "apple": "https://music.apple.com/de/song/…",
     "aehnlich": ["golden-pulse", "riverside-light"]
   }
   ```

3. `node _src/build.mjs` ausführen und alles committen.

| Feld | Bedeutung |
|---|---|
| `slug` | Adresse und Bildname, nur Kleinbuchstaben und Bindestriche |
| `titel` | Songtitel |
| `titelZusatz` | steht im Browser-Tab hinter dem Titel; ein Text für beide Sprachen oder `{ "de": …, "en": … }`, wenn er übersetzt werden soll |
| `datum` | Erscheinungstag als JJJJ-MM-TT |
| `genre`, `text` | Genre und Beschreibung, Deutsch und Englisch |
| `kurz` | optional: kürzerer Text für die Startseite; sonst nimmt das Skript den ersten Satz |
| `spotify`, `apple` | Links zum Song; `apple` ist optional |
| `vormerken` | optional, vor dem Erscheinen: Pre-Save-Link statt `spotify`. Dann zeigt die Seite „Auf Spotify vormerken“ und „Erscheint am …“. Nach dem Erscheinen entfernen und `spotify`/`apple` eintragen |
| `aehnlich` | optional: diese Songs stehen bei „Mehr von Veriatax“ vorne, danach alle übrigen, neueste zuerst |

Wird ein Song aus `musik.json` gelöscht, bleibt sein Ordner unter `music/` liegen und muss von Hand entfernt werden.

## Sprachen

Die Seiten mit Inhalt gibt es zweimal: Englisch unter `/` und Deutsch unter `/de/`, zum Beispiel
`/games/mindforge/` und `/de/games/mindforge/`. So finden Suchmaschinen auch die deutschen Texte.

- **Der Ordner `de/` wird ganz vom Skript erzeugt. Dort nichts von Hand ändern.**
  Das Skript nimmt die englische Seite und setzt die deutschen Texte aus ihrem Wörterbuch
  (`pageTrans.de`, auf der Startseite `js/i18n.js`) direkt ins HTML. Bilder und Video wechseln auf die
  deutsche Fassung (`data-src-de`), Links zeigen auf die deutschen Seiten.
- Titel und Beschreibung der deutschen Seiten stehen in `_src/build.mjs` unter `META_DE`, bei Songs
  kommen sie aus `musik.json`.
- Welche Seiten eine deutsche Fassung haben, steht in `DEUTSCH`. Datenschutz, Impressum, Lizenzen und
  die 404-Seite bleiben eine Seite mit Umschalter, weil dort beide Sprachen schon im HTML stehen.
- Der Baustein `sprache` im Kopf jeder Seite setzt die hreflang-Angaben und leitet weiter:
  - Englische Seite: Wer Deutsch gewählt hat oder einen deutschen Browser ohne Wahl nutzt, kommt zur deutschen Fassung.
  - Deutsche Seite: Nur wer ausdrücklich Englisch gewählt hat, kommt zur englischen.
  - Der Knopf DE/EN speichert die Wahl und wechselt die Seite.

Neue Seite mit deutscher Fassung: den Pfad in `DEUTSCH` eintragen, Titel und Beschreibung in `META_DE`,
die Markierung `<!-- gemeinsam:sprache -->` / `<!-- /gemeinsam:sprache -->` direkt nach `<link rel="canonical">`
setzen und `initLang`/`toggleLang` wie auf den anderen Seiten schreiben.
