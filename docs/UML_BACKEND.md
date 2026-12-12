# UML-Klassendiagramm & Architektur – Backend (Battleship Battle Royale)

Dieses Dokument stellt die Struktur des Spring-Boot-Backends (`com.battleship.backend`) in Form von UML-Diagrammen auf Basis des aktuellen Quellcodes dar. Alle Bezeichner (Klassen-, Methoden- und Attributnamen) entsprechen exakt der Implementierung.

---

## 1. Paket- und Schichtenarchitektur

Das Backend folgt einer klassischen Schichtenarchitektur ohne Datenbankpersistenz (reine In-Memory-Datenhaltung in `GameService` über `ConcurrentHashMap<String, GameSession>`):

```mermaid
flowchart TD
    App["BackendApplication (Spring Boot)"]
    Ctrl["controller: GameController, HealthController"]
    Svc["service: GameService"]
    Dom["domain: GameSession, Player, Ship, CellMarker, CombatLogEntry, Coord, Enums"]
    Dto["dto: 17 Request- & Response-Records"]
    Exc["exception: GameException, GlobalExceptionHandler"]

    App --> Ctrl
    Ctrl --> Svc
    Ctrl --> Dto
    Svc --> Dom
    Svc --> Dto
    Svc --> Exc
    Dto --> Dom
    Exc --> Ctrl
```

---

## 2. UML-Klassendiagramm: Controller, Service, Domäne & Exceptions

```mermaid
classDiagram
    direction TB

    class BackendApplication {
        <<SpringBootApplication>>
        +main(args: String[]) void$
    }

    class HealthController {
        <<RestController>>
        +health() Map~String, String~
    }

    class GameController {
        <<RestController>>
        -gameService: GameService
        +GameController(gameService: GameService)
        +listGames() List~GameSummaryDto~
        +createGame(request: CreateGameRequest) JoinGameResponse
        +joinGame(roomCode: String, request: JoinGameRequest) JoinGameResponse
        +getState(roomCode: String, playerId: String) GameStateResponse
        +updateSettings(roomCode: String, playerId: String, request: UpdateSettingsRequest) GameStateResponse
        +startPlacement(roomCode: String, playerId: String) GameStateResponse
        +randomizePlacement(roomCode: String, playerId: String) GameStateResponse
        +placeShip(roomCode: String, playerId: String, request: PlaceShipRequest) GameStateResponse
        +setReady(roomCode: String, playerId: String, request: ReadyRequest) GameStateResponse
        +moveShip(roomCode: String, playerId: String, request: MoveShipRequest) GameStateResponse
        +rotateShip(roomCode: String, playerId: String, request: RotateShipRequest) GameStateResponse
        +shoot(roomCode: String, playerId: String, request: ShootRequest) ShootResponse
        +endTurn(roomCode: String, playerId: String) GameStateResponse
        +rematch(roomCode: String, playerId: String) GameStateResponse
    }

    class GameService {
        <<Service>>
        -ROOM_ALPHABET: String$
        -PLAYER_COLORS: List~String~$
        -FLEET_TEMPLATE: List~ShipType~$
        -sessions: Map~String, GameSession~
        -random: SecureRandom
        +listGames() List~GameSummaryDto~
        +createGame(request: CreateGameRequest) JoinGameResponse
        +joinGame(roomCode: String, request: JoinGameRequest) JoinGameResponse
        +getState(roomCode: String, playerId: String) GameStateResponse
        +updateSettings(roomCode: String, playerId: String, request: UpdateSettingsRequest) GameStateResponse
        +startPlacement(roomCode: String, playerId: String) GameStateResponse
        +randomizePlacement(roomCode: String, playerId: String) GameStateResponse
        +placeShip(roomCode: String, playerId: String, request: PlaceShipRequest) GameStateResponse
        +setReady(roomCode: String, playerId: String, ready: boolean) GameStateResponse
        +moveShip(roomCode: String, playerId: String, request: MoveShipRequest) GameStateResponse
        +rotateShip(roomCode: String, playerId: String, request: RotateShipRequest) GameStateResponse
        +shoot(roomCode: String, playerId: String, request: ShootRequest) ShootResponse
        +endTurn(roomCode: String, playerId: String) GameStateResponse
        +rematch(roomCode: String, playerId: String) GameStateResponse
        -applyStormShrink(session: GameSession) void
        -checkVictory(session: GameSession) void
        -placeFleetRandomly(session: GameSession, player: Player, occupied: Set~Coord~) void
        -tryPlaceShipRandomly(gridSize: int, shipId: String, ownerId: String, type: ShipType, occupied: Set~Coord~) Ship
        -validatePlacementCells(session: GameSession, cells: List~Coord~, ignoreShipId: String) void
        -validateMovementCells(session: GameSession, cells: List~Coord~, ignoreShipId: String) void
        -collectOccupiedCells(session: GameSession, ignoreShipId: String, ignorePlayerId: String) Set~Coord~
        -findEnemyShipAt(session: GameSession, shooterId: String, x: int, y: int) HitTarget
        -toStateResponse(session: GameSession, viewerId: String) GameStateResponse
        -toShipDto(s: Ship) ShipDto
    }

    class HitTarget {
        <<record, private>>
        +player: Player
        +ship: Ship
        +segmentIndex: int
    }

    class GameSession {
        +MIN_PLAYERS: int$
        +DEFAULT_MAX_PLAYERS: int$
        +DEFAULT_GRID_SIZE: int$
        -MAX_LOG_ENTRIES: int$
        -roomCode: String
        -hostId: String
        -gridSize: int
        -maxPlayers: int
        -stormEnabled: boolean
        -phase: GamePhase
        -players: List~Player~
        -currentTurnIndex: int
        -roundNumber: int
        -stormInset: int
        -hasShotThisTurn: boolean
        -winnerId: String
        -cellMarkers: Map~Coord, CellMarker~
        -combatLog: List~CombatLogEntry~
        -nextLogId: long
        -lastUpdatedAt: Instant
        +GameSession(roomCode: String, hostId: String)
        +addLog(type: String, message: String) void
        +touch() void
        +findPlayer(playerId: String) Optional~Player~
        +getCurrentPlayer() Player
        +canStormShrinkFurther() boolean
        +willStormShrinkAfterThisRound() boolean
        +distanceOutsideSafeZone(x: int, y: int, inset: int) int
        +isOutsideSafeZone(x: int, y: int, inset: int) boolean
        +resetForRematch() void
    }

    class Player {
        -id: String
        -name: String
        -color: String
        -ready: boolean
        -eliminated: boolean
        -kills: int
        -shotsFired: int
        -shotsHit: int
        -ships: List~Ship~
        +Player(id: String, name: String, color: String)
        +findShip(shipId: String) Optional~Ship~
        +aliveShipsCount() int
        +totalHp() int
        +maxHp() int
        +resetTurnFlags() void
        +resetForRematch() void
        +incrementKills() void
        +incrementShotsFired() void
        +incrementShotsHit() void
    }

    class Ship {
        -id: String
        -ownerId: String
        -type: ShipType
        -x: int
        -y: int
        -orientation: Orientation
        -damaged: boolean[]
        -movedThisTurn: boolean
        +Ship(id: String, ownerId: String, type: ShipType, x: int, y: int, orientation: Orientation)
        +computeCells(x: int, y: int, orientation: Orientation, length: int) List~Coord~$
        +cells() List~Coord~
        +segmentIndexAt(cx: int, cy: int) int
        +occupies(cx: int, cy: int) boolean
        +hitSegment(index: int) boolean
        +damageFurthestOutsideSegment(outsideDistance: ToIntFunction~Coord~) boolean
        +isSunk() boolean
        +intactSegments() int
        +damagedFlags() List~Boolean~
        +setPosition(x: int, y: int, orientation: Orientation) void
    }

    class CellMarker {
        <<record>>
        +x: int
        +y: int
        +round: int
        +outcome: ShotOutcome
        +shooterName: String
        +targetName: String
    }

    class CombatLogEntry {
        <<record>>
        +id: long
        +round: int
        +type: String
        +message: String
    }

    class Coord {
        <<record>>
        +x: int
        +y: int
    }

    class GamePhase {
        <<enumeration>>
        LOBBY
        PLACEMENT
        IN_PROGRESS
        FINISHED
    }

    class ShipType {
        <<enumeration>>
        CRUISER
        DESTROYER
        SUBMARINE
        -displayName: String
        -length: int
        +displayName() String
        +length() int
    }

    class Orientation {
        <<enumeration>>
        HORIZONTAL
        VERTICAL
        +toggled() Orientation
    }

    class Direction {
        <<enumeration>>
        UP
        DOWN
        LEFT
        RIGHT
        -dx: int
        -dy: int
        +dx() int
        +dy() int
    }

    class ShotOutcome {
        <<enumeration>>
        MISS
        HIT
        ALREADY_HIT
        SUNK
    }

    class GameException {
        <<RuntimeException>>
        -status: HttpStatus
        +GameException(status: HttpStatus, message: String)
        +getStatus() HttpStatus
    }

    class GlobalExceptionHandler {
        <<RestControllerAdvice>>
        +handleGameException(ex: GameException) ResponseEntity~Map~
        +handleValidation(ex: MethodArgumentNotValidException) ResponseEntity~Map~
    }

    %% Beziehungen
    GameController --> "1" GameService : delegiert an
    GameService o-- "0..*" GameSession : verwaltet sessions
    GameService *-- HitTarget : innere Klasse
    GameService ..> GameException : wirft
    GameService ..> Direction : nutzt
    GameService ..> Coord : berechnet
    GlobalExceptionHandler ..> GameException : behandelt

    GameSession *-- "0..*" Player : enthält players
    GameSession *-- "0..*" CellMarker : speichert cellMarkers
    GameSession *-- "0..*" CombatLogEntry : protokolliert combatLog
    GameSession --> "1" GamePhase : aktueller Zustand
    GameSession ..> Coord : Schlüssel in Map

    Player *-- "0..*" Ship : besitzt ships
    Ship --> "1" ShipType : Typ
    Ship --> "1" Orientation : Ausrichtung
    Ship ..> Coord : liefert Felder

    CellMarker --> "1" ShotOutcome : Ergebnis
    HitTarget --> "1" Player : Zielspieler
    HitTarget --> "1" Ship : Zielschiff
```

---

## 3. UML-Klassendiagramm: API-Verträge (DTOs)

Alle DTOs im Paket `com.battleship.backend.dto` sind als unveränderliche Java-`record`s umgesetzt:

```mermaid
classDiagram
    direction LR

    %% Request-DTOs
    class CreateGameRequest {
        <<record>>
        +playerName: String
        +gridSize: Integer
        +maxPlayers: Integer
        +stormEnabled: Boolean
    }

    class JoinGameRequest {
        <<record>>
        +playerName: String
    }

    class UpdateSettingsRequest {
        <<record>>
        +gridSize: Integer
        +maxPlayers: Integer
        +stormEnabled: Boolean
    }

    class PlaceShipRequest {
        <<record>>
        +shipId: String
        +x: int
        +y: int
        +orientation: Orientation
    }

    class ReadyRequest {
        <<record>>
        +ready: boolean
    }

    class MoveShipRequest {
        <<record>>
        +shipId: String
        +direction: Direction
    }

    class RotateShipRequest {
        <<record>>
        +shipId: String
    }

    class ShootRequest {
        <<record>>
        +x: int
        +y: int
    }

    %% Response-DTOs
    class JoinGameResponse {
        <<record>>
        +roomCode: String
        +playerId: String
        +state: GameStateResponse
    }

    class GameSummaryDto {
        <<record>>
        +roomCode: String
        +hostName: String
        +phase: GamePhase
        +playerCount: int
        +maxPlayers: int
        +gridSize: int
        +stormEnabled: boolean
    }

    class GameStateResponse {
        <<record>>
        +roomCode: String
        +phase: GamePhase
        +gridSize: int
        +maxPlayers: int
        +roundNumber: int
        +hostId: String
        +currentTurnPlayerId: String
        +currentTurnPlayerName: String
        +hasShotThisTurn: boolean
        +winnerId: String
        +winnerName: String
        +zone: ZoneDto
        +players: List~PlayerPublicDto~
        +myShips: List~ShipDto~
        +revealedShips: List~ShipDto~
        +markers: List~CellMarkerDto~
        +combatLog: List~CombatLogDto~
    }

    class ShootResponse {
        <<record>>
        +outcome: ShotOutcome
        +x: int
        +y: int
        +targetPlayerName: String
        +sunkShipName: String
        +eliminatedPlayerName: String
        +message: String
        +state: GameStateResponse
    }

    class ZoneDto {
        <<record>>
        +enabled: boolean
        +stormInset: int
        +shrinksAfterRound: boolean
        +safeMin: int
        +safeMax: int
    }

    class PlayerPublicDto {
        <<record>>
        +id: String
        +name: String
        +color: String
        +host: boolean
        +ready: boolean
        +eliminated: boolean
        +aliveShips: int
        +totalShips: int
        +totalHp: int
        +maxHp: int
        +kills: int
        +shotsFired: int
        +shotsHit: int
    }

    class ShipDto {
        <<record>>
        +id: String
        +ownerId: String
        +type: ShipType
        +name: String
        +length: int
        +x: int
        +y: int
        +orientation: Orientation
        +damaged: List~Boolean~
        +sunk: boolean
        +movedThisTurn: boolean
    }

    class CellMarkerDto {
        <<record>>
        +x: int
        +y: int
        +round: int
        +outcome: ShotOutcome
        +shooterName: String
        +targetName: String
    }

    class CombatLogDto {
        <<record>>
        +id: long
        +round: int
        +type: String
        +message: String
    }

    %% Beziehungen zwischen DTOs
    JoinGameResponse *-- "1" GameStateResponse : state
    ShootResponse *-- "1" GameStateResponse : state
    GameStateResponse *-- "1" ZoneDto : zone
    GameStateResponse *-- "0..*" PlayerPublicDto : players
    GameStateResponse *-- "0..*" ShipDto : myShips / revealedShips
    GameStateResponse *-- "0..*" CellMarkerDto : markers
    GameStateResponse *-- "0..*" CombatLogDto : combatLog
```

---

## 4. Kurze Erläuterung der Komponenten (Deutsch)

- **Controller (`GameController`, `HealthController`):** Stellt die zustandslose REST-API unter `/api/games` bzw. `/api/health` bereit, validiert Eingaben per `@Valid` und delegiert an `GameService`.
- **Service (`GameService`):** Hält alle aktiven Spielräume (`GameSession`) im Arbeitsspeicher (`ConcurrentHashMap`) und synchronisiert Zugriffe je Session (`synchronized (session)`). Implementiert die gesamte Spiellogik: Raumverwaltung, Flottenaufstellung, Zugwechsel, Schussauswertung, Schiffsbewegung/-rotation, Battle-Royale-Sturm sowie Siegprüfung.
- **Domänenmodell (`domain`):**
  - `GameSession`: Zentrales Aggregat eines Spielraums inklusive Phase (`GamePhase`), Spielerliste, Runden-/Zugzähler, Sturm-Status, Treffermarkierungen (`CellMarker`) und Kampfprotokoll (`CombatLogEntry`).
  - `Player`: Repräsentiert einen Spieler samt Statistiken (`kills`, `shotsFired`, `shotsHit`) und seiner Flotte (`Ship`).
  - `Ship`: Verwaltet Position, Ausrichtung (`Orientation`), Typ (`ShipType`: `CRUISER` Länge 3, `DESTROYER` Länge 2, `SUBMARINE` Länge 2) und segmentweisen Schaden (`boolean[] damaged`).
- **Fehlerbehandlung (`exception`):** `GameException` kapselt HTTP-Statuscode und Fehlermeldung; `GlobalExceptionHandler` wandelt fachliche Fehler sowie Validierungsfehler (`MethodArgumentNotValidException`) in einheitliche JSON-Antworten (`{"error": "..."}`) um.
- **DTOs (`dto`):** 17 Java-`record`s definieren den strikten API-Vertrag zwischen Frontend und Backend; sensible Daten (wie gegnerische Schiffspositionen vor Spielende) werden über `toStateResponse(...)` herausgefiltert.
