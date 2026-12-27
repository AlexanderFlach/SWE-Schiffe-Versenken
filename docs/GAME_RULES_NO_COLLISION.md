# GAME_RULES.md – Spielregeln & Spezifikation (Battleship Battle Royale)

Diese Datei ist die verbindliche Spezifikation für alle Spielmechaniken, Zahlenwerte, Spielphasen, Item-Effekte und Grenzfälle im Projekt **Battleship Battle Royale**. Beide Unterteams (Backend & Frontend) sowie KI-Assistenten richten sich strikt nach diesen Festlegungen.

---

## 1. Spielidee & Design-Entscheidungen (Übertragung in den Mehrspieler)

**Battleship Battle Royale** überträgt den Klassiker *Schiffe versenken* in ein vernetztes LAN-Mehrspielerspiel für **3 bis 8 Spieler** (optionaler 2-Spieler-Testmodus für die Entwicklung), die im Modus Jeder-gegen-Jeden (Free-for-All) auf einer **gemeinsamen Karte** gegeneinander antreten, bis nur noch ein Spieler mit mindestens einem intakten Schiff übrig ist.

### Zentrale Design-Antworten (gemäß Aufgabenstellung Abschnitt 3.2)
* **Spieler & Rollen:** Alle Spieler haben dieselbe Rolle (Free-for-All). Mindestspielerzahl: **3**, Maximalspielerzahl: **8** (optional 2 im Dev-Modus).
* **Gemeinsame Spielwelt (Exklusive Feldbelegung):** Alle Spieler agieren auf **derselben geteilten Karte**, deren Größe dynamisch mit der Spieleranzahl skaliert. Jedes Kartenfeld `(x, y)` kann zu jedem Zeitpunkt von **maximal einem Schiffsteil** belegt sein (keine dauerhaften Mehrfachbelegungen).
* **Zugreihenfolge:** Es gilt primär das **Round-Robin-Prinzip** (Spieler ziehen nacheinander), sodass auf Treffer und Bewegungen direkt reagiert und ein getroffenes Schiff gezielt verfolgt werden kann. 
* **Sichtbarkeit & Anti-Cheat:** Die Positionen der eigenen Schiffe sind nur für den jeweiligen Spieler sichtbar. Fremde Schiffe sind unsichtbar, solange sie nicht durch Treffer, Aufklärungs-Items oder Schiffsfähigkeiten aufgedeckt werden. Sichtbar für alle sind:
  * bereits beschossene Felder (`HIT`, `MISS`, `SUNK`),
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
  * Empfohlen: 2–4 Spieler = 14×14, 5–6 Spieler = 18×18, 7–8 Spieler = 22×22, aber Spielfeldgröße kann in der Lobby selbst gewählt werden zwischen diesen Stufen
* **Koordinatensystem (0-basiert im Backend / API):**
  * `x` (Spalte): `0` bis `N - 1` (in der UI als Buchstaben `A`, `B`, …).
  * `y` (Zeile): `0` bis `N - 1` (in der UI als Zahlen `1`, `2`, …).

### 2.2 Flotte pro Spieler (inkl. Schiffsfähigkeiten & Bewegungsreichweite)
Jeder Spieler startet mit einer Flotte von **3 Schiffen** (10 Schiffsfelder):

| Schiffstyp (`ShipType`) | Länge | Anzahl | Bewegungsreichweite / Zug | Aktive Schiffsfähigkeit (`ShipAbility`) | Sprite-Referenz (Beispiel) | Passive Fähigkeit |
| :--- | :---: | :---: | :---: | :--- | :--- | - |
| `CARRIER` (Flugzeugträger) | 5 | 1 | 1 | 1 Schuss | `ship_carrier.png` | - |
| `CRUISER` (Kreuzer) | 3 | 1 | 1 | Repariert ein ausgewähltes Schiff vollständig, geht nur bei getroffenen Booten, nicht bei gesunkenen. Kann nur einmal pro Spiel genutzt werden | `ship_cruiser.png` | - |
| `SCOUT` (Aufklärungsboot) | 2 | 1 | 1 | 3 Felder bewegen | `ship_destroyer.png` | Felder direkt anliegend an das Boot werden aufgedeckt |

> **Hinweis zu Schiffsfähigkeiten:** Jedes noch nicht versenkte Schiff besitzt eine eigene aktive Fähigkeit (`ShipAbility`). Pro Zug kann ein Spieler in Schritt 1 entweder **ein Item aus dem Inventar** ODER **die Fähigkeit genau eines eigenen, noch schwimmenden Schiffes** einsetzen.

### 2.3 Platzierungsregeln & Kollisionsauflösung (Blindes Platzieren & Minimal-Shift)
* **Ausrichtung:** Nur horizontal (`HORIZONTAL`) oder vertikal (`VERTICAL`).
* **Grenzen:** Alle Felder müssen vollständig innerhalb der Karte (`0 <= x < N`, `0 <= y < N`) liegen.
* **Eigene Schiffe:** Schiffe **desselben Spielers** dürfen sich **nicht überlappen**. Direkte Nachbarschaft (Kante an Kante / Ecke an Ecke) ist erlaubt.
* **Blindes Platzieren (Anti-Cheat):** Während der `PLACEMENT`-Phase platziert jeder Spieler isoliert auf seiner lokalen Kartenansicht, ohne dass Belegungen anderer Spieler sichtbar sind oder beim Setzen blockiert werden. Dadurch können vor Rundenstart vorübergehende Überschneidungen zwischen Schiffen verschiedener Spieler entstehen.
* **Stilles automatisches Verschieben (Minimal-Shift):** Sobald alle Spieler bereit sind (`ready = true`) oder der 45-Sekunden-Timer abläuft, löst das Backend alle Überschneidungen zwischen verschiedenen Spielern vor Start der ersten Runde automatisch auf:
  * Das Backend prüft die Schiffe in zufälliger Spielerreihenfolge.
  * Überschneidet sich ein Schiff mit einem bereits fixierten Schiff eines anderen Spielers, verschiebt das Backend das betroffene Schiff um die **kleinstmögliche Distanz** (bevorzugt 1–2 Felder in Richtung Kartenmitte, notfalls mit Drehung) auf die nächstgelegene vollständig freie Position innerhalb der Karte.
  * **Informationsschutz:** Nur der jeweils verschobene Spieler erhält einen privaten Hinweis auf seine angepasste Startposition (*„Dein Boot wurde durch eine Strömung leicht versetzt“*). Es wird **nicht** offengelegt, welches fremde Schiff die Überschneidung verursacht hat.
* **Auto-Place / Timeout:** Schließt ein Spieler die Platzierung nicht rechtzeitig ab, generiert das Backend automatisch eine gültige Zufallsplatzierung ohne Eigen- oder Fremd-Überlappung.

---

## 3. Spielphasen & Rundenablauf

### 3.1 Round-Robin (Sequenzielle Spielerzüge)

1. **`LOBBY`**
   * Host erstellt Session (4-stelliger Code). Spieler treten mit eindeutigem Nickname (2–16 Zeichen) bei.
   * Start ab mindestens 3 Spielern (bzw. 2 im Dev-Modus). Beitritt danach gesperrt.
2. **`PLACEMENT` (Aufbauphase – 45 Sekunden)**
   * Alle Spieler platzieren gleichzeitig und verdeckt ihre 3 Schiffe auf der gemeinsamen Karte.
   * Nach Ablauf der 45 Sekunden (oder sobald alle `ready = true` sind) prüft das Backend auf Überlappungen zwischen Spielern (siehe 2.3) und lost eine zufällige Startreihenfolge aus.
3. **`PLAYER_TURN` (Zug eines einzelnen Spielers – Round-Robin)**
   * Genau ein aktiver Spieler (`currentTurnPlayerId`) ist am Zug. Ein Zug besteht aus **3 aufeinanderfolgenden Teilschritten**, die der Spieler innerhalb seines Zug-Zeitlimits ausführt:
     1. **Teilschritt 2 – Schiffsbewegung:** Der Spieler wählt **ein** eigenes, noch nicht versenktes Schiff und bewegt es entsprechend seiner Bewegungsreichweite (Details in Abschnitt 4.1).
     2. **Teilschritt 1 – Item oder Schiffsfähigkeit:** Der Spieler nutzt **entweder** 1 Item aus seinem Inventar **oder** 1 aktive Fähigkeit eines eigenen, noch nicht versenkten Schiffes.
     3. **Teilschritt 3 – Schuss:** Der Spieler wählt eine Zielkoordinate `(x, y)` auf der gemeinsamen Karte und feuert.
   * **Zug-Abschluss & öffentliche Zug-Übersicht:** Nach dem Schuss (oder Ablauf des Zug-Timers) wechselt das Zugrecht zum nächsten lebenden Spieler im Round-Robin. Alle Spieler erhalten folgende öffentliche Übersicht über den abgeschlossenen Zug:
     * Welches Item oder welche Schiffsfähigkeit eingesetzt wurde (falls genutzt – ohne geheime Aufklärungsdaten preiszugeben),
     * Ob ein Schiff bewegt wurde (jedoch **nicht** Start- oder Zielkoordinate),
     * Auf welche Koordinate `(x, y)` geschossen wurde und welches Ergebnis der Schuss hatte.
4. **`ROUND_END_EVENTS` (Rundenende & Welt-Events)**
   * Sobald alle lebenden Spieler einmal am Zug waren, ist eine vollständige Runde abgeschlossen. Das Backend führt die Sturm-Verkleinerung aus und startet die nächste Runde beim ersten lebenden Spieler der Reihenfolge.
5. **`FINISHED` (Spielende)**
   * Sobald nur noch $\le 1$ Spieler mit mindestens einem intakten Schiff übrig ist (`ALIVE`), endet das Spiel und die Platzierung (1 bis $N$) wird angezeigt.

---

## 4. Detailregeln: Bewegung, Schießen & Trefferlogik

### 4.1 Schiffsbewegung & Bumper-Mechanik
* Pro Zug darf maximal **ein** eigenes Schiff bewegt werden.
* Ein Schiff kann vorwärts/rückwärts und seitwärts fahren (`UP`, `DOWN`, `LEFT`, `RIGHT`). Es kann sich während der Bewegung nicht drehen.
* Ein beschädigtes Schiff kann sich normal bewegen.
* **Anti-Cheat-Vorschau:** Die UI zeigt alle Zielfelder innerhalb der Bewegungsreichweite als wählbar an, sofern sie innerhalb der Kartengrenzen liegen und nicht durch ein **eigenes** Schiff blockiert sind. Unsichtbare fremde Schiffe werden in der Bewegungsvorschau **nicht** als blockiert markiert, damit Spieler die Umgebung nicht kostenlos durch Ausprobieren abtasten können.
* **Kollision bei Bewegung (Bumper-Mechanik):**
  * Prüft das Backend beim Ausführen der Bewegung, dass mindestens ein Zielfeld bereits von einem **fremden Schiff** (oder einem eigenen Schiff) belegt ist, darf das ziehende Schiff nicht auf dieses Feld fahren (keine Überlappung).
  * **Rückprall & Zugverbrauch:** Das ziehende Schiff stößt sanft ab („Bumper-Effekt“), **bleibt auf seiner ursprünglichen Position stehen**, und der Bewegungsschritt (`MOVEMENT`) für diesen Zug gilt dennoch als verbraucht.
  * **Informationsschutz:** Der ziehende Spieler erhält lediglich die Rückmeldung, dass der Weg blockiert war („Weg blockiert – Boot prallt zurück“). Das fremde Schiff wird dadurch **nicht** aufgedeckt, und es werden weder Besitzer, Schiffstyp noch Ausrichtung des Hindernisses preisgegeben.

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
  * Der Spieler, der den finalen Treffer gelandet hat, erhält als Eliminierungs-Bonus **1 zufälliges Item**.

---

## 5. Battle-Royale-Sturm & Itemvergebung

### 5.1 Der Sturm (Map-Verkleinerung)
* Um Camping am Kartenrand zu verhindern und Schiffsbewegungen zu erzwingen, zieht sich von außen nach innen ein Sturm zusammen.
* Die Endzone des Sturms ist jede Runde zufällig auf der Karte
* Die Zone wird alle 2 Runden um ein Feld kleiner

### 5.3 Verfügbare Items (`ItemType`)
| Item | Drop-Chance | Zielwahl | Effekt |
| :--- | :---: | :--- | :--- |
| **`SONAR_PING`** (Sonar-Boje) | 35 % | Koordinate `(x, y)` | Deckt die gesamte Spalte oder Zeile (drehbar) **nur für den Anwender** auf (zeigt alle dort befindlichen fremden Schiffe). |
| **`Salve`** | 30 % | `(x, y)` + Ausrichtung (`H`/`V`) | Modifiziert den Schuss im nächsten Schuss-Zug, sodass er ein 3x3 Feld trifft |
| **`SHIELD`** (Schutzboje) | 20 % | Koordinate `(x, y)` | Schützt ein $2 \times 2$-Gebiet auf der Karte vor 2 Schüssen (`BLOCKED`). Alle Spieler bekommen das Feedback, dass der Schuss geblockt wurde |

---

## 6. API- & Datenmodell-Referenz (Mapping für Backend & Frontend)

Verbindliche Enum-Werte für `com.battleship.backend.dto` und `src/types/game.ts`:

* `GamePhase`: `LOBBY`, `PLACEMENT`, `PLAYER_TURN`, `ROUND_END_EVENTS`, `FINISHED`
* `TurnStep` *(Teilschritte innerhalb von `PLAYER_TURN`)*: `MOVEMENT`, `ABILITY_OR_ITEM`, `SHOOTING`
* `PlayerStatus`: `ALIVE`, `ELIMINATED`, `DISCONNECTED`
* `ShipType`: `CARRIER`, `CRUISER`, `SCOUT`
* `ShipAbility`: `EXTRA_SHOT` (`CARRIER` – 1 zusätzlicher Schuss), `FULL_REPAIR` (`CRUISER` – vollständige Reparatur eines beschädigten eigenen Schiffes, 1× pro Spiel), `EXTENDED_MOVE` (`SCOUT` – 3 Felder bewegen)
* `Orientation`: `HORIZONTAL`, `VERTICAL` *(für Schiffsplatzierung, `SONAR_PING` und `SALVO`)*
* `Direction`: `UP`, `DOWN`, `LEFT`, `RIGHT` *(für Schiffsbewegung)*
* `ItemType`: `SONAR_PING`, `SALVO`, `SHIELD`
* `ShotOutcome`: `HIT`, `MISS`, `SUNK`, `BLOCKED`

Verbindliche Rahmenwerte aus den Abschnitten 1–5:

* **Kartengrößen (`gridSize`):** `14`, `18`, `22`
* **Spieleranzahl:** `3` bis `8` (`2` im optionalen Dev-Modus)
* **Aufbauphase (`PLACEMENT`):** `45` Sekunden (danach Auto-Place bei Timeout)
* **Sturm-Verkleinerung:** alle `2` Runden um `1` Feld (Endzone zufällig)
