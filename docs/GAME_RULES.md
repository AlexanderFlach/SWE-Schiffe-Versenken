# GAME_RULES.md – Spielregeln & Spezifikation (Battleship Battle Royale)

Diese Datei ist die verbindliche Spezifikation für alle Spielmechaniken, Zahlenwerte, Spielphasen, Item-Effekte und Grenzfälle im Projekt **Battleship Battle Royale**. Beide Unterteams (Backend & Frontend) sowie KI-Assistenten richten sich strikt nach diesen Festlegungen.

---

## 1. Spielidee & Design-Entscheidungen (Übertragung in den Mehrspieler)

**Battleship Battle Royale** überträgt den Klassiker *Schiffe versenken* in ein vernetztes LAN-Mehrspielerspiel für **3 bis 8 Spieler** (optionaler 2-Spieler-Testmodus für die Entwicklung), die im Modus Jeder-gegen-Jeden (Free-for-All) auf einer **gemeinsamen Karte** gegeneinander antreten, bis nur noch ein Spieler mit mindestens einem intakten Schiff übrig ist.

### Zentrale Design-Antworten (gemäß Aufgabenstellung Abschnitt 3.2)
* **Spieler & Rollen:** Alle Spieler haben dieselbe Rolle (Free-for-All). Mindestspielerzahl: **3**, Maximalspielerzahl: **8** (optional 2 im Dev-Modus).
* **Gemeinsame Spielwelt:** Alle Spieler agieren auf **derselben geteilten Karte**, deren Größe dynamisch mit der Spieleranzahl skaliert. Da alle Schiffe auf derselben Karte liegen, sind Mehrfachbelegungen von Feldern durch verschiedene Spieler möglich – und auch das versehentliche Treffen eigener Schiffe ist möglich.
* **Zugreihenfolge:** Es gilt primär das **Round-Robin-Prinzip** (Spieler ziehen nacheinander), sodass auf Treffer und Bewegungen direkt reagiert und ein getroffenes Schiff gezielt verfolgt werden kann. Zusätzlich ist in Abschnitt 3.2 eine **Alternative Variante (Phasen-Simultanzug)** dokumentiert.
* **Sichtbarkeit & Anti-Cheat:** Die Positionen der eigenen Schiffe sind nur für den jeweiligen Spieler sichtbar. Fremde Schiffe sind unsichtbar, solange sie nicht durch Treffer, Aufklärungs-Items oder Schiffsfähigkeiten aufgedeckt werden. Sichtbar für alle sind:
  * bereits beschossene Felder (`HIT`, `MISS`, `SUNK`),
  * gespawnte Treibgut-Kisten auf der Karte `[OFFEN – siehe Punkt 4 unten]`,
  * die schrumpfende Sturmzone (Battle-Royale-Zone),
  * eine öffentliche Zug-Zusammenfassung nach jedem Zug (eingesetztes Item/Fähigkeit, ob und welches Schiff bewegt wurde – jedoch **ohne** Zielkoordinate der Bewegung –, sowie die beschossene Koordinate),
  * der Spielerstatus (`ALIVE`, `ELIMINATED`, `DISCONNECTED`) sowie die Anzahl der noch schwimmenden Schiffe pro Spieler (nicht deren Position oder Typ vor der Versenkung).
  Das Backend filtert API-Responses strikt pro `playerId`-Token.
* **Verbindlicher Spielstand (SSoT):** Allein der Arbeitsspeicher des Host-Backends verwaltet die autoritative Wahrheit (Zugreihenfolge, Timer, Kollisionen, Sturm, Treffer, Sieg).
* **Inhaltliche Vorgaben & Jugendfreiheit:** Keine Gewaltdarstellungen, Personen oder Blut. Stilisierte Retro-Pixel-Art-Optik (ferngesteuerte Spielzeugboote / Sonar-Markierungen / Wasserfontänen / Farbbojen).

---

## 2. Gemeinsame Karte, Skalierung & Schiffsflotte

### 2.1 Dynamische Kartengröße
* Die gemeinsame Karte ist ein quadratisches Raster ($N \times N$), das mit der Spieleranzahl skaliert:
  * `[OFFEN / KLÄRUNGSBEDARF: Konkrete Rastergrößen pro Spieleranzahl festlegen, z. B. 3–4 Spieler = 14×14, 5–6 Spieler = 18×18, 7–8 Spieler = 22×22]`
* **Koordinatensystem (0-basiert im Backend / API):**
  * `x` (Spalte): `0` bis `N - 1` (in der UI als Buchstaben `A`, `B`, …).
  * `y` (Zeile): `0` bis `N - 1` (in der UI als Zahlen `1`, `2`, …).

### 2.2 Flotte pro Spieler (inkl. Schiffsfähigkeiten & Bewegungsreichweite)
Jeder Spieler startet mit einer Flotte von **5 Schiffen** (17 Schiffsfelder):

| Schiffstyp (`ShipType`) | Länge | Anzahl | Bewegungsreichweite / Zug | Aktive Schiffsfähigkeit (`ShipAbility`) | Sprite-Referenz (Beispiel) |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `CARRIER` (Flugzeugträger) | 5 | 1 | `[OFFEN – z. B. 1 Feld]` | `[OFFEN]` | `ship_carrier.png` |
| `BATTLESHIP` (Schlachtschiff) | 4 | 1 | `[OFFEN – z. B. 1 Feld]` | `[OFFEN]` | `ship_battleship.png` |
| `CRUISER` (Kreuzer) | 3 | 1 | `[OFFEN – z. B. 2 Felder]` | `[OFFEN]` | `ship_cruiser.png` |
| `SUBMARINE` (U-Boot) | 3 | 1 | `[OFFEN – z. B. 2 Felder]` | `[OFFEN]` | `ship_submarine.png` |
| `SCOUT` / `DESTROYER` (Aufklärungsboot) | 2 | 1 | **Höhere Reichweite** als andere Boote `[OFFEN – z. B. 3–4 Felder]` | `[OFFEN – z. B. Aufklärungs-Scan]` | `ship_destroyer.png` |

> **Hinweis zu Schiffsfähigkeiten:** Jedes noch nicht versenkte Schiff besitzt eine eigene aktive Fähigkeit (`ShipAbility`). Pro Zug kann ein Spieler in Schritt 1 entweder **ein Item aus dem Inventar** ODER **die Fähigkeit genau eines eigenen, noch schwimmenden Schiffes** einsetzen. `[OFFEN: Haben Schiffsfähigkeiten einen Cooldown in Runden oder begrenzte Ladungen?]`

### 2.3 Platzierungsregeln & Überlappung
* **Ausrichtung:** Nur horizontal (`HORIZONTAL`) oder vertikal (`VERTICAL`).
* **Grenzen:** Alle Felder müssen vollständig innerhalb der Karte (`0 <= x < N`, `0 <= y < N`) liegen.
* **Eigene Schiffe:** Schiffe **desselben Spielers** dürfen sich **nicht überlappen**. Direkte Nachbarschaft (Kante an Kante / Ecke an Ecke) ist erlaubt.
* **Schiffe verschiedener Spieler (Überlappung erlaubt):** Da alle Spieler verdeckt auf derselben Karte platzieren (und Schiffe sich im Spiel bewegen), dürfen Felder von Schiffen **verschiedener Spieler** übereinander liegen:
  * Nach Abschluss der Platzierungsphase (sowie sobald eine Bewegung zu einer Überlappung führt) sendet das Backend eine private Systemmeldung an beide betroffenen Spieler: *„Achtung: Eines deiner Schiffe [Schiffstyp] überlappt sich mit einem fremden Schiff!“*
  * Das gegnerische Schiff wird dadurch **nicht** aufgedeckt und seine genaue Position auf dem Schiff nicht verraten.
* **Auto-Place / Timeout:** Schließt ein Spieler die Platzierung nicht rechtzeitig ab, generiert das Backend automatisch eine gültige Zufallsplatzierung ohne Eigen-Überlappung.

---

## 3. Spielphasen & Rundenablauf

### 3.1 Hauptvariante: Round-Robin (Sequenzielle Spielerzüge)

1. **`LOBBY`**
   * Host erstellt Session (4-stelliger Code). Spieler treten mit eindeutigem Nickname (2–16 Zeichen) bei.
   * Start ab mindestens 3 Spielern (bzw. 2 im Dev-Modus). Beitritt danach gesperrt.
2. **`PLACEMENT` (Aufbauphase – 45 Sekunden)**
   * Alle Spieler platzieren gleichzeitig und verdeckt ihre 5 Schiffe auf der gemeinsamen Karte.
   * Nach Ablauf der 45 Sekunden (oder sobald alle `ready = true` sind) prüft das Backend auf Überlappungen zwischen Spielern (siehe 2.3) und lost eine zufällige Startreihenfolge aus.
3. **`PLAYER_TURN` (Zug eines einzelnen Spielers – Round-Robin)**
   * Genau ein aktiver Spieler (`currentTurnPlayerId`) ist am Zug. Ein Zug besteht aus **3 aufeinanderfolgenden Teilschritten**, die der Spieler innerhalb seines Zug-Zeitlimits `[OFFEN – z. B. 25 oder 30 Sekunden]` ausführt:
     1. **Teilschritt 1 – Item oder Schiffsfähigkeit (optional):** Der Spieler nutzt **entweder** 1 Item aus seinem Inventar **oder** 1 aktive Fähigkeit eines eigenen, noch nicht versenkten Schiffes (oder überspringt diesen Schritt).
     2. **Teilschritt 2 – Schiffsbewegung (optional):** Der Spieler wählt **ein** eigenes, noch nicht versenktes Schiff und bewegt es entsprechend seiner Bewegungsreichweite (Details in Abschnitt 4.1). Fährt das Schiff dabei über ein Feld mit einer Treibgut-Kiste, sammelt der Spieler diese ein.
     3. **Teilschritt 3 – Schuss (Pflichtaktion, falls nicht übersprungen/Timeout):** Der Spieler wählt eine Zielkoordinate `(x, y)` auf der gemeinsamen Karte und feuert.
   * **Zug-Abschluss & öffentliche Zug-Übersicht:** Nach dem Schuss (oder Ablauf des Zug-Timers) wechselt das Zugrecht zum nächsten lebenden Spieler im Round-Robin. Alle Spieler erhalten folgende öffentliche Übersicht über den abgeschlossenen Zug:
     * Welches Item oder welche Schiffsfähigkeit eingesetzt wurde (falls genutzt – ohne geheime Aufklärungsdaten preiszugeben),
     * Ob ein Schiff bewegt wurde und **welcher Schiffstyp** sich bewegt hat (jedoch **nicht** Start- oder Zielkoordinate),
     * Auf welche Koordinate `(x, y)` geschossen wurde und welches Ergebnis der Schuss hatte.
4. **`ROUND_END_EVENTS` (Rundenende & Welt-Events)**
   * Sobald alle lebenden Spieler einmal am Zug waren, ist eine vollständige Runde abgeschlossen. Das Backend führt die Runden-Events aus (Sturm-Verkleinerung, Spawnen neuer Treibgut-Kisten – siehe Abschnitt 5) und startet die nächste Runde beim ersten lebenden Spieler der Reihenfolge.
5. **`FINISHED` (Spielende)**
   * Sobald nur noch $\le 1$ Spieler mit mindestens einem intakten Schiff übrig ist (`ALIVE`), endet das Spiel und die Platzierung (1 bis $N$) wird angezeigt.

---

### 3.2 Alternative Variante: Phasen-Simultanzug (Alle Spieler phasenweise gleichzeitig)

Um Wartezeiten bei 6–8 Spielern zu minimieren, ohne dass Bewegung und Schuss unberechenbar gleichzeitig kollidieren, kann alternativ folgender Rundenablauf gewählt werden:

1. **`PHASE_1_ABILITY` (Item / Schiffsfähigkeit – z. B. 10 Sekunden, alle gleichzeitig):**
   * Alle lebenden Spieler wählen gleichzeitig und verdeckt **ein Item** oder **eine Schiffsfähigkeit** (oder „Keine Aktion“).
   * Sobald alle eingeloggt haben oder der Timer abläuft, wertet das Backend alle Items/Fähigkeiten aus.
2. **`PHASE_2_MOVEMENT` (Bewegungsphase – z. B. 12 Sekunden, alle gleichzeitig):**
   * Auf Basis des aktualisierten Zustands nach Phase 1 wählen alle lebenden Spieler gleichzeitig **ein Schiff** und dessen Zielbewegung (und sammeln dabei ggf. Treibgut-Kisten ein).
   * Sobald alle eingeloggt haben oder der Timer abläuft, führt das Backend alle Bewegungen aus und prüft auf neue Überlappungen zwischen Spielern.
3. **`PHASE_3_SHOOTING` (Schussphase – z. B. 12 Sekunden, alle gleichzeitig):**
   * Alle lebenden Spieler sehen die bereits aktualisierten (aber weiterhin verdeckten) Schiffspositionen und wählen gleichzeitig eine Zielkoordinate `(x, y)` für ihren Schuss.
   * Nach Ablauf oder Lock-In aller Spieler wertet das Backend alle Schüsse gleichzeitig aus.
4. **`ROUND_END_EVENTS`:** Identisch zu Variante 3.1 (Sturm & Kisten-Spawn).

---

## 4. Detailregeln: Bewegung, Schießen & Trefferlogik

### 4.1 Schiffsbewegung
* Pro Zug darf maximal **ein** eigenes Schiff bewegt werden.
* Ein Schiff kann nur vorwärts/rückwärts entlang seiner Ausrichtung fahren. Es kann nicht seitwärts fahren und sich auch nicht drehen.
* Ein beschädigtes Schiff kann sich bewegen. `[OFFEN / KLÄRUNGSBEDARF: Kürzere Strecke bei beschädigten Schiffen?]`
* **Kollision bei Bewegung:**
  * Ein Schiff darf **nicht** auf ein Feld gezogen werden, das bereits von einem **anderen eigenen Schiff** belegt ist.
  * Zieht ein Schiff auf ein Feld, auf dem ein **gegnerisches Schiff** liegt, ist der Zug erlaubt; beide Spieler erhalten die Überlappungs-Benachrichtigung (siehe 2.3).
  * Zieht ein Schiff auf oder über ein Feld mit einer **Treibgut-Kiste**, wird die Kiste sofort eingesammelt (siehe Abschnitt 5.2). Alle Spieler erhalten eine Benachrichtugung, dass die Kiste eingesammelt wurde, aber nicht welcher Inhalt.

### 4.2 Schießen & Treffer auf der gemeinsamen Karte
* Ein Spieler kann auf jede beliebige Koordinate `(x, y)` der gemeinsamen Karte schießen.
* **Eigenbeschuss (Friendly Fire):** Liegt auf `(x, y)` ein Schiff des Schützen selbst (z. B. weil dort ein eigenes und ein gegnerisches Schiff überlappen), werden **alle** auf `(x, y)` liegenden Schiffsteile getroffen – also sowohl das gegnerische als auch das eigene Schiff!
* **Rückmeldung bei Treffer (`HIT`):**
  * Wird ein Schiffsteil auf `(x, y)` getroffen, wird das Feld als getroffen markiert (`HIT`).
  * Es wird öffentlich gemeldet, dass auf `(x, y)` ein Treffer gelandet wurde und wessen Schiff getroffen wurde, **nicht aber**, um welchen Schiffstyp es sich handelt.
  * Treffer werden auf der Karte markiert, bewegen sich aber nicht mit dem Schiff mit, wenn dieses weiterfährt.
* **Versenkung (`SUNK`):**
  * Sind alle Felder eines Schiffes getroffen, sinkt das Schiff (`SUNK`).
  * Erst bei vollständiger Versenkung wird öffentlich für alle bekannt gegeben, **welcher Spieler** welches **konkrete Schiff (`ShipType`, z. B. „Kreuzer“)** verloren hat.
* **Eliminierung (`ELIMINATED`):**
  * Hat ein Spieler kein Schiff mehr übrig, wechselt sein Status auf `ELIMINATED`.
  * Der Spieler, der den finalen Treffer gelandet hat, erhält als Eliminierungs-Bonus **1 zufälliges Item** (sofern ein Inventar-Slot frei ist).

---

## 5. Runden-Events: Battle-Royale-Sturm & Treibgut-Kisten

Am Ende jeder vollständigen Runde (`ROUND_END_EVENTS`) werden weltweite Events durch das Backend ausgelöst:
(`[OFFEN / KLÄRUNGSBEDARF: nach jeder Runde oder nur zu bestimmten Runden]`)

### 5.1 Der Sturm (Map-Verkleinerung)
* Um Camping am Kartenrand zu verhindern und Schiffsbewegungen zu erzwingen, zieht sich von außen nach innen ein Sturm zusammen.
* Die Endzone des Sturms ist jede Runde zufällig, aber generell eher mittig auf der Karte
* `[OFFEN / KLÄRUNGSBEDARF: Sturm-Parameter definieren:]`
  * Ab welcher Runde startet der Sturm und alle wie viele Runden schrumpft die sichere Zone um 1 Ring?
  * Was passiert mit Schiffen, die am Rundenende im Sturm stehen (z. B. 1 Schaden pro Runde an einem zufälligen Feld des Schiffes im Sturm)?

### 5.2 Treibgut-Kisten (Loot-Spawns)
* Treibgut-Kisten werden als **Runden-Event zufällig vom Backend** auf freien Wasserfeldern innerhalb der sicheren Zone gespawnt.
* Die Position ist für jeden Spieler sichtbar. 
* `[OFFEN / KLÄRUNGSBEDARF: Wie viele Kisten spawnen zu Spielbeginn und wie viele pro Runde?]`
* **Einsammeln durch Überfahren:** Kisten werden eingesammelt, indem ein eigenes Schiff (z. B. das schnelle Aufklärungsboot) in der Bewegungsphase über das Kisten-Feld fährt oder darauf stehen bleibt.
* **Inventar-Limit:** Maximal **2 Items** pro Spieler. Ist das Inventar voll, bleibt die Kiste liegen (oder wird verbraucht `[OFFEN]`).

### 5.3 Verfügbare Items (`ItemType`)
| Item | Drop-Chance | Zielwahl | Effekt |
| :--- | :---: | :--- | :--- |
| **`SONAR_PING`** (Sonar-Boje) | 35 % | Koordinate `(x, y)` | Deckt ein $3 \times 3$-Gebiet um `(x, y)` **nur für den Anwender** auf (zeigt alle dort befindlichen fremden Schiffe). |
| **`TORPEDO_SALVO`** (Dreifach-Salve) | 30 % | `(x, y)` + Ausrichtung (`H`/`V`) | Feuert in der Schussphase gleichzeitig auf `(x, y)` und die beiden angrenzenden Felder in gewählter Linie (3 Felder). |
| **`SHIELD`** (Schutzboje) | 20 % | Koordinate `(x, y)` | Schützt ein $2 \times 2$-Gebiet auf der Karte **für diese Runde** vor allen Schüssen (`BLOCKED`). |
| **`REPAIR_DRONE`** (Reparatur-Drohne) | 15 % | Eigenes beschädigtes Schiff | Repariert **1 getroffenes Feld** eines eigenen Schiffes, das noch nicht versenkt (`SUNK`) ist. |

---

## 6. Verbindungsabbrüche, Timeouts & Grenzfälle

* **Heartbeat / Polling-Timeout:** Jeder `GET /api/sessions/{sessionId}/state`-Request aktualisiert den `lastSeen`-Zeitstempel des Spielers.
* **Verbindungsverlust (`DISCONNECTED`):** Geht **15 Sekunden** lang kein Poll eines Spielers ein:
  * In der **`LOBBY`**: Der Spieler wird automatisch entfernt.
  * Im laufenden Spiel: Der Spieler wird als `DISCONNECTED` markiert. Sein Zug wird im Round-Robin automatisch übersprungen, bis er sich mit seinem `playerId`-Token wieder verbindet (`REJOIN`).
* **Host-Verlust:** Verliert der Host die Verbindung, überträgt das Backend die Host-Rechte automatisch an den ältesten noch verbundenen Spieler in der Session.
* **Gleichzeitige Eliminierung:** Verursacht ein Schuss (z. B. überlappende Schiffe oder Torpedo-Salve) die gleichzeitige Versenkung der letzten Schiffe der letzten beiden lebenden Spieler, gewinnt der Spieler mit dem höheren verursachten Gesamtschaden der Partie; bei Gleichstand endet das Spiel unentschieden (`DRAW`).

---

## 7. API- & Datenmodell-Referenz (Mapping für Backend & Frontend)

Verbindliche Enum-Werte für `com.battleship.backend.dto` und `src/types/game.ts`:

* `GamePhase`: `LOBBY`, `PLACEMENT`, `PLAYER_TURN` *(bzw. `PHASE_1_ABILITY`, `PHASE_2_MOVEMENT`, `PHASE_3_SHOOTING`)*, `ROUND_END_EVENTS`, `FINISHED`
* `PlayerStatus`: `ALIVE`, `ELIMINATED`, `DISCONNECTED`
* `ShipType`: `CARRIER`, `BATTLESHIP`, `CRUISER`, `SUBMARINE`, `SCOUT`
* `Orientation`: `HORIZONTAL`, `VERTICAL`
* `ItemType`: `SONAR_PING`, `TORPEDO_SALVO`, `SHIELD`, `REPAIR_DRONE`
* `ShotOutcome`: `HIT`, `MISS`, `SUNK`, `BLOCKED`, `ALREADY_HIT`