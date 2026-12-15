# UI Styleguide: Friendships – 16-Bit Retro Design System (`UI_SPEC.md`)

> **Verbindliche Richtlinie für alle Frontend-KI-Agents und Entwickler.** Diese Datei definiert den reinen visuellen Styleguide (Farb-Tokens, Typografie, Komponenten-Styling, Spielfeld-Darstellung und Sprites) für **„Friendships“** (`frontend/`). Layout-Strukturen werden separat über Prompts definiert – alle UI-Elemente müssen jedoch strikt diesem Styleguide folgen.

## 1. Visuelle Leitidee & Ästhetik (Friendships)

Das Design orientiert sich an einem **freundlichen 16-Bit Retro-Brettspiel auf einem tropischen Meer**:

* **Sichtbarer Spieltitel:** Der offizielle Titel im UI lautet **„Friendships“**.
* **Strikte Top-Down-Perspektive (90° Draufsicht):** Das gesamte Spielfeld, alle Spielzeugboote, Ballons, Affen, Wasserringe und Schatzkisten werden konsequent aus der **reinen Vogelperspektive (Top-Down View)** dargestellt – ohne isometrische Verzerrung oder Seitenansicht.
* **Gewaltfreie, spielerische Darstellung:** Bunte Spielzeugboote tragen Luftballons und bleiben während der gesamten Partie unversehrt. Es gibt **keine Waffen, keine Fadenkreuze, keine Explosionen und keine sichtbaren Schäden** an Booten. Auch Buttons, Meldungen und der Spielverlauf (`CombatLog`) nutzen eine konsequent spielerische Sprache.
* **Harte Kanten & abgestufte Pixelecken:** Keine weichen Verläufe (`linear-gradient` verboten), kein Blur (`backdrop-filter` / `box-shadow` mit Blur verboten). Ecken sind entweder hart (`border-radius: 0px`) oder nutzen abgestufte Pixelecken (Pixel-Notches).
* **Konturen & Trennlinien:** Markante Konturen nutzen `2px` oder `4px` (`solid`) in Marineblau (`--border-pixel-navy`). Innerhalb ruhiger Flächen (z. B. Wasser-Raster oder Karten-Unterteilungen) sind feinere Trennlinien (`1px` oder `2px`) erlaubt.
* **Taktile 3D-Pixel-Bevels (Stepped Shading):** Tiefe entsteht über harte 1-stufige Pixel-Highlights (oben/links hell) und harte Pixel-Schatten (unten/rechts dunkel), sodass Buttons fühlbar eindrückbar wirken.

## 2. Design-Tokens (CSS Custom Properties)

Alle Farben, Rahmen und Schriften müssen zentral in `frontend/src/index.css` als CSS-Variablen definiert und in Komponenten ausschließlich über `var(--...)` referenziert werden.

### 2.1 Farbpalette (Tropisches Meer & Spielbrett)

```css
:root {
  /* Hintergrund & Wasser (Tropisches Meer) */
  --bg-canvas: #65DED9;            /* Helles Türkis (App-Hintergrund & ruhiges Wasser) */
  --bg-screen-water: #36C9D0;      /* Klares Tropen-Türkis (Spielfeld-Wasserfläche) */
  --bg-screen-water-dark: #28AEB5; /* Dunklere Abstufung für feine Raster-Trennlinien */
  --bg-screen-highlight: #8CF0EC;  /* Helle Wasser-Reflexe & Hover-Hervorhebung */

  /* Menüflächen & Karten */
  --bg-panel-cream: #FFF8E7;       /* Warmes Creme (Haupt-Menüflächen, Cards, Boxen) */
  --bg-panel-cream-dark: #EDE2C8;  /* Dunkleres Creme (Sekundär-Flächen, inaktive Elemente) */
  --bg-surface-white: #FFFFFF;     /* Reines Weiß (Input-Felder, leere Schnüre/Highlights) */

  /* Text, Outlines & Schatten */
  --border-pixel-navy: #103454;    /* Dunkles Marineblau (Primäre Konturen & Text) */
  --shadow-pixel-hard: #103454;    /* Harter Pixel-Schatten ohne Blur */

  /* Haupt- & Nebenaktionen (Buttons & Akzente) */
  --accent-yellow: #FFD447;        /* Sonnengelb (Hauptaktion / Primary CTA, dunkle Schrift) */
  --accent-yellow-hover: #FFE17D;  /* Helles Gelb (Hover-Zustand Primary CTA) */
  --accent-yellow-dark: #D9AD26;   /* Dunkles Goldgelb (Bevel-Unterkante / Pressed) */
  --accent-mint: #39E2CB;          /* Frisches Mint (Nebenaktion / Secondary CTA, dunkle Schrift) */
  --accent-mint-hover: #69EFE0;    /* Helles Mint (Hover-Zustand Secondary CTA) */
  --accent-mint-dark: #22B5A1;     /* Dunkles Mint (Bevel-Unterkante / Pressed) */

  /* Semantische Spiel-Zustände (Spielzeugboote & Ballons) */
  --state-balloon-popped: #FF5E7E; /* Konfetti-Farbe bei geplatztem Ballon (`HIT`) */
  --state-ship-retired: #8FA6B8;   /* Ausgeschiedenes, intaktes Boot ohne Ballons (`SUNK`) */
  --state-splash: #FFFFFF;         /* Kleiner weißer Wasserring (`MISS`) */
  --state-ship: #FF8C42;           /* Buntes Spielzeugboot (`SHIP`) */
  --state-zone-storm: #E05A47;     /* Schrumpfende Zone / Strömungsrand (`Shrinking Zone`) */
  --state-loot: #FFD447;           /* Schatzkiste / Überraschungsbox (`Loot Crates`) */
  --state-valid: #2EC4B6;          /* Gültige Platzierung / Bewegung */
  --state-invalid: #E63946;        /* Ungültige Platzierung / Blockiert */

  /* Typografie (Strikte 3-Bereiche-Trennung) */
  --font-pixel-display: 'Press Start 2P', monospace; /* Bereich 1: Logo "Friendships" & Haupttitel */
  --font-pixel-label: 'Silkscreen', monospace;       /* Bereich 2: Einzelne Wörter, Button-Labels & Badges */
  --font-body: 'Nunito', sans-serif;                 /* Bereich 3: Fließtext, Meldungen & längere Beschreibungen */

  --text-dark: #103454;            /* Standard-Textfarbe (Marineblau) */
  --text-light: #FFFFFF;           /* Text auf dunklen Badges/Kontrasten */
  --text-muted: #4A6B82;           /* Sekundärtexte, Labels & Koordinaten */
}
```

### 2.2 Typografie-Regeln (Strikte Trennung in 3 Bereiche)

Die drei Schriftarten haben klar abgegrenzte Einsatzgebiete und dürfen nicht miteinander vermischt werden:

1. **Bereich 1 – Logo & Titel (`--font-pixel-display` / `Press Start 2P`):**
   Wird ausschließlich für das **„Friendships“**-Logo, Panel- und Sektions-Titel, den Raumcode sowie große Ergebnis-Banner eingesetzt.
2. **Bereich 2 – Einzelne Wörter & Button-Labels (`--font-pixel-label` / `Silkscreen`):**
   Wird ausschließlich für kurze, prägnante Einzelwörter und UI-Labels verwendet – insbesondere für **Button-Labels** (z. B. *„Starten“*, *„Beitreten“*, *„Drehen“*, *„Bereit“*), Status-Badges, Tabs und Grid-Koordinaten (`A`–`J`, `1`–`10`).
3. **Bereich 3 – Fließtext (`--font-body` / `Nunito`):**
   Wird für alle zusammenhängenden Sätze, längeren Texte, Spielverlauf-Meldungen (`CombatLog`), Formular-Eingaben, Regeln, Hilfetexte und Spielerbeschreibungen verwendet, um maximale Lesbarkeit sicherzustellen.

### 2.3 Rahmen, Schatten & Abstände

* **Pixel-Einheit (`--px`):** `4px` (alle Versatz-Schatten und Pixel-Abstufungen sind Vielfache von `2px` oder `4px`).
* **Konturen & Trennlinien:** Außenkonturen nutzen `2px` oder `4px solid var(--border-pixel-navy)`. Feine interne Trennlinien nutzen `1px` oder `2px`.
* **Harter Pixel-Schatten:** `box-shadow: 4px 4px 0px var(--shadow-pixel-hard);`
* **Abgestufte Pixelecken:** Klassische `border-radius` Verläufe sind verboten; stattdessen sind eckige Kästen (`0px`) oder gestufte Pixel-Ecken zulässig.

## 3. Oberflächen- & Komponenten-Spezifikation

### 3.1 Panels & Karten (`.retro-panel`)

* **Oberfläche:** Hintergrund in `--bg-panel-cream` mit marineblauer Kontur (`4px solid var(--border-pixel-navy)`), Fließtext in `--text-dark` (`--font-body`) und hartem Versatz-Schatten (`4px 4px 0px var(--shadow-pixel-hard)`).
* **Header-Banner:** Abgetrennter Kopfbalken (`border-bottom: 2px solid var(--border-pixel-navy)`) mit Titel in `--font-pixel-display`.

### 3.2 Arcade-Buttons (`.retro-btn`)

Buttons sind fühlbar eindrückbar gestaltet und tragen immer dunkle Schrift (`--text-dark`) auf leuchtenden Flächen:

* **Normalzustand:**
  * `border: 4px solid var(--border-pixel-navy);`
  * Helles Highlight oben/links (`inset 4px 4px 0px rgba(255, 255, 255, 0.45)`), dunkler Schatten unten/rechts (`inset -4px -4px 0px rgba(16, 52, 84, 0.25)`), äußerer Versatz-Schatten (`4px 4px 0px var(--shadow-pixel-hard)`).
  * Schrift zwingend in `--font-pixel-label` (`Silkscreen`), zentriert.
* **Hover-Zustand:** Wechsel auf die hellere Abstufung (`--accent-yellow-hover` bzw. `--accent-mint-hover`), `cursor: pointer`.
* **Active / Pressed-Zustand:**
  ```css
  transform: translate(4px, 4px);
  box-shadow: inset 4px 4px 0px rgba(16, 52, 84, 0.3);
  ```
* **Disabled-Zustand:** Fläche in `--bg-panel-cream-dark`, Text in `--text-muted`, kein äußerer Schatten, `cursor: not-allowed`.
* **Button-Varianten:**
  * `primary` (Hauptaktionen wie *Raum erstellen*, *Beitreten*, *Feld wählen*, *Bereit*): `--accent-yellow` mit `--text-dark`
  * `secondary` (Nebenaktionen wie *Drehen* (`ROTATE`), *Zurück*, *Optionen*): `--accent-mint` mit `--text-dark`

### 3.3 Spielfeld & Felder (`BattleGrid.tsx`)

* **Zusammenhängende Wasserfläche:** Das Spielfeld bildet eine ruhige, zusammenhängende Wasserfläche (`--bg-screen-water`) in reiner **Top-Down-Draufsicht** mit Außenkontur (`4px solid var(--border-pixel-navy)`).
* **Logisches Raster & Koordinaten:** Das logische Grid bleibt durch feine Trennlinien (`1px solid var(--bg-screen-water-dark)`) klar strukturiert. Spalten (`A`–`J`) und Zeilen (`1`–`10`) sind auch bei maximaler Rastergröße gut lesbar in `--text-dark` (`--font-pixel-label`) beschriftet.
* **Ein Ballon pro Segment & Eindeutigkeit:** Ein Boot mit $n$ Segmenten startet mit $n$ einzeln befestigten Ballons. Platzt ein Ballon, bleiben die übrigen Ballons an ihrem Platz; eine **sichtbare leere Schnur** zeigt exakt an, welcher Ballon fehlt (auch ohne Farbe/Animation erkennbar). Bei senkrechten und waagerechten Booten in der Draufsicht muss jeder Ballon und jede leere Schnur visuell eindeutig seiner jeweiligen Grid-Zelle zugeordnet bleiben.

#### 3.3.1 Darstellung überlappender Boote auf derselben Zelle (Top-Down View)

Da mehrere Spielzeugboote (eigene und aufgedeckte fremde Boote) dieselbe Grid-Zelle belegen dürfen, gelten für die **Top-Down-Draufsicht** folgende Regeln, damit kein Boot in Nachbarzellen ragt und alle Ballons lesbar bleiben:

1. **Parallele Überlappung (gleiche Ausrichtung, z. B. beide horizontal oder beide vertikal):**
   * Die Boote teilen sich die Zelle über **zwei parallele Fahrspuren (Sub-Lanes)** innerhalb der Zellgrenzen (bei horizontalen Booten obere vs. untere Zellhälfte; bei vertikalen Booten linke vs. rechte Zellhälfte).
   * Das **eigene Boot** liegt immer auf der primären Spur (oben bzw. links) mit voller `2px` Marineblau-Kontur (`--border-pixel-navy`); das **aufgedeckte fremde Boot** liegt auf der sekundären Spur mit farbiger Spieler-Markierung (Wimpel/Kontur).
   * Jeder Ballon (bzw. leere Schnur) bleibt direkt an seinem Boots-Rumpf verankert, sodass beide Zustände gleichzeitig ablesbar sind.
2. **Kreuzende Überlappung (horizontal + vertikal auf derselben Zelle):**
   * In der Draufsicht kreuzen sich beide Rümpfe optisch im Zentrum der Zelle (Brücken-/Kreuzungs-Darstellung).
   * Das **eigene Boot** liegt immer visuell **über** dem fremden Boot.
   * Um eine Verdeckung der Ballons in der Zellmitte zu verhindern, werden die Ballons/Schnüre der beiden sich kreuzenden Segmente diagonal versetzt innerhalb derselben Zelle positioniert (Boot A in der oberen linken Zellen-Ecke, Boot B in der unteren rechten Zellen-Ecke).
3. **Stapel-Badge (`+N`) & Hover-Inspektion (ab 3+ Booten auf einer Zelle):**
   * Liegen 3 oder mehr Boote auf derselben Koordinate, werden maximal 2 Boote gleichzeitig auf dem Feld gezeichnet (Priorität: eigenes Boot vor zuletzt aufgedecktem Boot).
   * Oben rechts in der Zelle erscheint ein kompaktes Pixel-Badge (`+1`, `+2` in `--accent-yellow` mit `2px solid var(--border-pixel-navy)` und `--font-pixel-label`).
   * Beim Hovern oder Antippen der Zelle öffnet sich ein kleines Pixel-Popover (`--bg-panel-cream`), das alle Boote auf dieser Koordinate mit Spielerfarbe und Ballon-Status auflistet.

#### 3.3.2 Zell-Zustände & Meldungen (Verbindliche Zuordnung zu `GAME_RULES.md`)

| Spielzustand / Enum | Visuelle Darstellung (Top-Down) | Beispieltext (UI & `CombatLog` in `--font-body`) |
| :--- | :--- | :--- |
| **Feldauswahl** (Hover / Fokus in `ACTIVE`) | Heller Auswahlring (`2px solid var(--bg-surface-white)` / `--accent-yellow`) auf dem Zielfeld, **kein Fadenkreuz** | *„Feld wählen“* |
| **`SHIP`** (Eigenes Boot) | Buntes, intaktes Spielzeugboot (`--state-ship`) in Draufsicht mit einem festgebundenen Ballon pro unbeschädigtem Segment | *„Boot bereit“* |
| **`HIT`** (Ballon geplatzt) | Kurzer Pixel-Konfettieffekt (`--state-balloon-popped`) am betroffenen Feld; Ballon verschwindet, **leere Schnur** bleibt sichtbar | *„Ballon geplatzt!“* |
| **`MISS`** (Kein Treffer) | Kleiner weißer Pixel-Wasserring (`--state-splash`) in Draufsicht auf der ruhigen Wasserfläche | *„Platsch!“* |
| **`SUNK`** (Alle Ballons geplatzt) | Das Boot bleibt **vollständig intakt und unbeschädigt** (`--state-ship-retired`), trägt keine Ballons mehr (nur leere Schnüre) und **der Affe setzt sich auf sein Boot** | *„Boot ausgeschieden“* |

* **Platzierungs- & Auswahl-Hervorhebung:** Beim Platzieren oder Bewegen eines Bootes (`PLACE` / `MOVE`) werden alle betroffenen Felder deutlich mit `--state-valid` (gültig) oder `--state-invalid` (ungültig) hervorgehoben.

### 3.4 Formulare & Inputs

* **Labels & Eingaben:** Feld-Labels nutzen `--font-pixel-label` (für einzelne Begriffe wie *„Name“*, *„Code“*), während die Eingaben selbst sowie Hilfetexte `--font-body` (`Nunito`) verwenden.
* **Text-Inputs & Selects:** Hintergrund `--bg-surface-white`, Text `--text-dark` (`--font-body`), `border: 2px solid var(--border-pixel-navy)`, leichter innerer Schatten oben/links (`inset 2px 2px 0px var(--bg-panel-cream-dark)`).
* **Fokus-Zustand:** Rahmen wechselt auf `4px solid var(--border-pixel-navy)` mit innerem Akzent in `--accent-yellow`.

## 4. Sprites & Assets ($16 \times 16$ Pixelraster, Top-Down)

Für Spielzeugboote, Ballons, leere Schnüre, den Affen, Wasserringe, Konfetti, Wasserreflexe und Schatzkisten werden Pixel-Art-Sprites in **Top-Down-Perspektive** eingesetzt:

* **Verbindliches Pixelraster ($16 \times 16$):** Alle Einzel-Sprites und Kacheln basieren zwingend auf einem **$16 \times 16$ Pixelraster** (bei mehrteiligen Booten $16 \times 16$ Pixel pro Segment). Sie werden ausschließlich ganzzahlig skaliert (z. B. $2\times = 32\text{ px}$, $3\times = 48\text{ px}$), damit keine Sub-Pixel-Verzerrungen entstehen.
* **Top-Down-Ausrichtung:** Boots-Sprites sind aus der 90°-Draufsicht gezeichnet (Bug, Deck und Heck klar erkennbar), sodass sie durch 90°-Rotation (`HORIZONTAL` / `VERTICAL`) nahtlos auf das Raster passen.
* **Pixel-Schärfe erzwingen:** Alle `<img>`-, `<canvas>`- und Sprite-Container müssen `image-rendering: pixelated;` (sowie `image-rendering: crisp-edges;`) verwenden.
* **Farbtreue zur Palette:** Sprites nutzen die definierten Farb-Tokens aus Abschnitt 2.1 (insbesondere `--border-pixel-navy` für Konturen und `--bg-screen-highlight` für dezente Wasserreflexe).
* **Dezente Animationen & Barrierefreiheit:**
  * Starte die Implementierung mit einer **statischen Ansicht**.
  * Optionaler Feinschliff per CSS: wenige Wasserreflexe, leichtes Schaukeln der Boote und sanft pendelnde Ballons (über CSS-`steps(...)` oder kleine Keyframes, ohne Game-Engine).
  * **Feste Hitboxen:** Die anklickbaren Grid-Felder bleiben während aller Animationen absolut fest und verschieben sich nicht.
  * **`prefers-reduced-motion`:** Wenn im System `prefers-reduced-motion: reduce` aktiv ist, müssen alle Schaukel-, Pendel- und Wasserreflex-Animationen deaktiviert werden.

## 5. Regeln für KI-Agents bei UI-Tasks

1. **Keine eigenen Farben erfinden:** Verwende ausschließlich die CSS-Variablen aus Abschnitt 2.1. Hardcoded Hex-Werte in Komponenten sind unzulässig.
2. **Strikte 3-Bereiche-Typografie einhalten:** Nutze `--font-pixel-display` nur für Logo & Titel, `--font-pixel-label` nur für Einzelwörter, Button-Labels & Koordinaten und `--font-body` (`Nunito`) für alle Fließtexte und Meldungen.
3. **Top-Down-Perspektive & Überlappungsregeln beachten:** Alle Spielfeld-Grafiken folgen der 90°-Draufsicht. Mehrfach belegte Zellen werden strikt nach Abschnitt 3.3.1 (Sub-Lanes bei parallelen Booten, Überkreuz-Ebenen mit diagonal versetzten Ballons bei kreuzenden Booten, `+N`-Badge ab 3 Booten) gerendert.
4. **Gewaltfreie Bildsprache einhalten:** Erzeuge niemals Sprites, Icons oder Texte mit Waffen, Fadenkreuzen, Explosionen oder beschädigten/sinkenden Booten.
5. **Eindeutigkeit ohne Farbe/Animation:** Stelle sicher, dass fehlende Ballons (leere Schnur) und ausgeschiedene Boote (inklusive sitzendem Affen) auch ohne Farbe oder Animation sofort erkennbar sind.
6. **Pixel-Rendering (`16x16`):** Halte das $16 \times 16$ Pixelraster ein und nutze `image-rendering: pixelated;` sowie `shape-rendering="crispEdges"`.
7. **Strikte Trennung von UI und Spiellogik:** Übernimm Positionen, Ausrichtung, Sichtbarkeit und Segmentzustände ausschließlich vom Backend (`frontend/src/types/game.ts`) und halte dich an `docs/GAME_RULES.md`.