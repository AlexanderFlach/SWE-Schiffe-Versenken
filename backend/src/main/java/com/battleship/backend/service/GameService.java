package com.battleship.backend.service;

import com.battleship.backend.domain.CellMarker;
import com.battleship.backend.domain.CombatLogEntry;
import com.battleship.backend.domain.Coord;
import com.battleship.backend.domain.Direction;
import com.battleship.backend.domain.GamePhase;
import com.battleship.backend.domain.GameSession;
import com.battleship.backend.domain.Orientation;
import com.battleship.backend.domain.Player;
import com.battleship.backend.domain.Ship;
import com.battleship.backend.domain.ShipType;
import com.battleship.backend.domain.ShotOutcome;
import com.battleship.backend.dto.CellMarkerDto;
import com.battleship.backend.dto.CombatLogDto;
import com.battleship.backend.dto.CreateGameRequest;
import com.battleship.backend.dto.GameStateResponse;
import com.battleship.backend.dto.GameSummaryDto;
import com.battleship.backend.dto.JoinGameRequest;
import com.battleship.backend.dto.JoinGameResponse;
import com.battleship.backend.dto.MoveShipRequest;
import com.battleship.backend.dto.PlaceShipRequest;
import com.battleship.backend.dto.PlacementNoticeDto;
import com.battleship.backend.dto.PlayerPublicDto;
import com.battleship.backend.dto.RotateShipRequest;
import com.battleship.backend.dto.ShipDto;
import com.battleship.backend.dto.ShootRequest;
import com.battleship.backend.dto.ShootResponse;
import com.battleship.backend.dto.UpdateSettingsRequest;
import com.battleship.backend.dto.ZoneDto;
import com.battleship.backend.exception.GameException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class GameService {

    private static final String ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final List<String> PLAYER_COLORS = List.of(
            "#22d3ee", // Cyan
            "#f59e0b", // Amber
            "#34d399", // Emerald
            "#fb7185", // Rose
            "#a78bfa", // Violet
            "#38bdf8"  // Sky
    );
    private static final List<ShipType> FLEET_TEMPLATE = List.of(
            ShipType.CARRIER,
            ShipType.CRUISER,
            ShipType.SCOUT
    );

    private final Map<String, GameSession> sessions = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final Clock clock;

    @Autowired
    public GameService() {
        this(Clock.systemUTC());
    }

    public GameService(Clock clock) {
        this.clock = clock;
    }

    @Scheduled(fixedRate = 500)
    public void checkTimeouts() {
        for (GameSession session : sessions.values()) {
            synchronized (session) {
                checkAndApplyTimeout(session);
            }
        }
    }

    public List<GameSummaryDto> listGames() {
        return sessions.values().stream()
                .sorted(Comparator.comparing(GameSession::getLastUpdatedAt).reversed())
                .map(s -> new GameSummaryDto(
                        s.getRoomCode(),
                        s.getPlayers().isEmpty() ? "-" : s.getPlayers().get(0).getName(),
                        s.getPhase(),
                        s.getPlayers().size(),
                        s.getMaxPlayers(),
                        s.getGridSize(),
                        s.isStormEnabled()
                ))
                .toList();
    }

    public JoinGameResponse createGame(CreateGameRequest request) {
        String name = sanitizeName(request.playerName());
        String roomCode = generateUniqueRoomCode();
        String playerId = UUID.randomUUID().toString();

        GameSession session = new GameSession(roomCode, playerId);
        if (request.gridSize() != null) {
            session.setGridSize(request.gridSize());
        }
        if (request.maxPlayers() != null) {
            session.setMaxPlayers(request.maxPlayers());
        }
        if (request.stormEnabled() != null) {
            session.setStormEnabled(request.stormEnabled());
        }

        Player host = new Player(playerId, name, PLAYER_COLORS.get(0));
        session.getPlayers().add(host);
        session.addLog("SYSTEM", name + " hat Raum " + roomCode + " erstellt.");
        sessions.put(roomCode, session);

        return new JoinGameResponse(roomCode, playerId, toStateResponse(session, playerId));
    }

    public JoinGameResponse joinGame(String roomCode, JoinGameRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            if (session.getPhase() != GamePhase.LOBBY) {
                throw new GameException(HttpStatus.CONFLICT, "Das Spiel läuft bereits oder ist beendet.");
            }
            if (session.getPlayers().size() >= session.getMaxPlayers()) {
                throw new GameException(HttpStatus.CONFLICT, "Der Raum ist bereits voll.");
            }
            String name = sanitizeName(request.playerName());
            boolean nameTaken = session.getPlayers().stream()
                    .anyMatch(p -> p.getName().equalsIgnoreCase(name));
            if (nameTaken) {
                throw new GameException(HttpStatus.CONFLICT, "Dieser Spielername ist im Raum bereits vergeben.");
            }

            String playerId = UUID.randomUUID().toString();
            String color = PLAYER_COLORS.get(session.getPlayers().size() % PLAYER_COLORS.size());
            Player player = new Player(playerId, name, color);
            session.getPlayers().add(player);
            session.addLog("SYSTEM", name + " ist dem Gefecht beigetreten.");

            return new JoinGameResponse(session.getRoomCode(), playerId, toStateResponse(session, playerId));
        }
    }

    public GameStateResponse getState(String roomCode, String playerId) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse updateSettings(String roomCode, String playerId, UpdateSettingsRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            requireHost(session, playerId);
            if (session.getPhase() != GamePhase.LOBBY) {
                throw new GameException(HttpStatus.CONFLICT, "Einstellungen können nur in der Lobby geändert werden.");
            }
            if (request.maxPlayers() < session.getPlayers().size()) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Maximale Spielerzahl darf nicht kleiner als aktuelle Spielerzahl sein.");
            }
            session.setGridSize(request.gridSize());
            session.setMaxPlayers(request.maxPlayers());
            session.setStormEnabled(request.stormEnabled());
            session.addLog("SYSTEM", "Lobby-Einstellungen aktualisiert ("
                    + request.gridSize() + "x" + request.gridSize()
                    + ", max. " + request.maxPlayers() + " Spieler, Sturm: "
                    + (request.stormEnabled() ? "An" : "Aus") + ").");
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse startPlacement(String roomCode, String playerId) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            requireHost(session, playerId);
            if (session.getPhase() != GamePhase.LOBBY) {
                throw new GameException(HttpStatus.CONFLICT, "Spiel wurde bereits gestartet.");
            }
            if (session.getPlayers().size() < GameSession.MIN_PLAYERS) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Mindestens 2 Spieler erforderlich, um das Spiel zu starten.");
            }

            Set<Coord> occupied = new HashSet<>();
            for (Player player : session.getPlayers()) {
                player.resetForRematch();
                placeFleetRandomly(session, player, occupied);
            }

            session.setPhase(GamePhase.PLACEMENT);
            startTimer(session, GameSession.PLACEMENT_DURATION_SECONDS);
            session.addLog("SYSTEM", "Flottenaufstellung gestartet! Positioniert eure 3 Schiffe und klickt auf Bereit (60 Sekunden).");
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse randomizePlacement(String roomCode, String playerId) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            if (session.getPhase() != GamePhase.PLACEMENT) {
                throw new GameException(HttpStatus.CONFLICT, "Schiffe können nur in der Aufstellungsphase neu verteilt werden.");
            }
            Player player = requirePlayer(session, playerId);
            player.setReady(false);

            Set<Coord> occupiedByOthers = collectOccupiedCells(session, null, player.getId());
            player.getShips().clear();
            placeFleetRandomly(session, player, occupiedByOthers);
            session.touch();
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse placeShip(String roomCode, String playerId, PlaceShipRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            if (session.getPhase() != GamePhase.PLACEMENT) {
                throw new GameException(HttpStatus.CONFLICT, "Schiffe können nur in der Aufstellungsphase frei platziert werden.");
            }
            Player player = requirePlayer(session, playerId);
            Ship ship = player.findShip(request.shipId())
                    .orElseThrow(() -> new GameException(HttpStatus.NOT_FOUND, "Schiff nicht gefunden."));

            List<Coord> targetCells = Ship.computeCells(
                    request.x(), request.y(), request.orientation(), ship.getType().length());
            validatePlacementCells(session, player, targetCells, ship.getId());

            ship.setPosition(request.x(), request.y(), request.orientation());
            player.setReady(false);
            session.touch();
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse setReady(String roomCode, String playerId, boolean ready) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            if (session.getPhase() != GamePhase.PLACEMENT) {
                throw new GameException(HttpStatus.CONFLICT, "Bereit-Status nur in der Aufstellungsphase möglich.");
            }
            Player player = requirePlayer(session, playerId);
            player.setReady(ready);

            boolean allReady = session.getPlayers().stream().allMatch(Player::isReady);
            if (allReady) {
                startBattle(session, false);
            } else {
                session.addLog("SYSTEM", player.getName() + (ready ? " ist gefechtsbereit." : " passt die Flotte noch an."));
            }
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse moveShip(String roomCode, String playerId, MoveShipRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            Player player = requireActiveTurnPlayer(session, playerId);
            Ship ship = player.findShip(request.shipId())
                    .orElseThrow(() -> new GameException(HttpStatus.NOT_FOUND, "Schiff nicht gefunden."));

            if (ship.isSunk()) {
                throw new GameException(HttpStatus.CONFLICT, "Versenkte Schiffe können nicht bewegt werden.");
            }
            if (ship.isMovedThisTurn()) {
                throw new GameException(HttpStatus.CONFLICT, "Dieses Schiff wurde in diesem Zug bereits bewegt.");
            }

            Direction dir = request.direction();
            int nx = ship.getX() + dir.dx();
            int ny = ship.getY() + dir.dy();
            List<Coord> targetCells = Ship.computeCells(nx, ny, ship.getOrientation(), ship.getType().length());
            validateMovementCells(session, targetCells, ship.getId());

            ship.setPosition(nx, ny, ship.getOrientation());
            ship.setMovedThisTurn(true);
            session.addLog("MOVE", player.getName() + " hat eines seiner Schiffe bewegt.");
            return toStateResponse(session, playerId);
        }
    }

    public GameStateResponse rotateShip(String roomCode, String playerId, RotateShipRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            Player player = requireActiveTurnPlayer(session, playerId);
            Ship ship = player.findShip(request.shipId())
                    .orElseThrow(() -> new GameException(HttpStatus.NOT_FOUND, "Schiff nicht gefunden."));

            if (ship.isSunk()) {
                throw new GameException(HttpStatus.CONFLICT, "Versenkte Schiffe können nicht gedreht werden.");
            }
            if (ship.isMovedThisTurn()) {
                throw new GameException(HttpStatus.CONFLICT, "Dieses Schiff wurde in diesem Zug bereits bewegt.");
            }

            Orientation nextOrientation = ship.getOrientation().toggled();
            List<Coord> targetCells = Ship.computeCells(
                    ship.getX(), ship.getY(), nextOrientation, ship.getType().length());
            validateMovementCells(session, targetCells, ship.getId());

            ship.setPosition(ship.getX(), ship.getY(), nextOrientation);
            ship.setMovedThisTurn(true);
            session.addLog("MOVE", player.getName() + " hat die Ausrichtung eines Schiffes geändert.");
            return toStateResponse(session, playerId);
        }
    }

    public ShootResponse shoot(String roomCode, String playerId, ShootRequest request) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            Player shooter = requireActiveTurnPlayer(session, playerId);
            if (session.isHasShotThisTurn()) {
                throw new GameException(HttpStatus.CONFLICT, "Du hast in diesem Zug bereits geschossen.");
            }

            int x = request.x();
            int y = request.y();
            if (x < 0 || y < 0 || x >= session.getGridSize() || y >= session.getGridSize()) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Zielkoordinate liegt außerhalb des Spielfelds.");
            }

            boolean hitsOwnShip = shooter.getShips().stream()
                    .anyMatch(s -> !s.isSunk() && s.occupies(x, y));
            if (hitsOwnShip) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Du kannst nicht auf deine eigenen Schiffe schießen.");
            }

            session.setHasShotThisTurn(true);
            shooter.incrementShotsFired();
            String coordLabel = formatCoord(x, y);

            HitTarget hit = findEnemyShipAt(session, shooter.getId(), x, y);
            if (hit == null) {
                session.getCellMarkers().put(new Coord(x, y),
                        new CellMarker(x, y, session.getRoundNumber(), ShotOutcome.MISS, shooter.getName(), null));
                String msg = shooter.getName() + " feuert auf " + coordLabel + " – Wasser!";
                session.addLog("MISS", msg);
                return new ShootResponse(ShotOutcome.MISS, x, y, null, null, null, msg,
                        toStateResponse(session, playerId));
            }

            Player targetPlayer = hit.player();
            Ship targetShip = hit.ship();
            boolean newlyDamaged = targetShip.hitSegment(hit.segmentIndex());

            if (!newlyDamaged) {
                session.getCellMarkers().put(new Coord(x, y),
                        new CellMarker(x, y, session.getRoundNumber(), ShotOutcome.ALREADY_HIT,
                                shooter.getName(), targetPlayer.getName()));
                String msg = shooter.getName() + " trifft bei " + coordLabel
                        + " einen bereits beschädigten Sektor von " + targetPlayer.getName() + ".";
                session.addLog("HIT", msg);
                return new ShootResponse(ShotOutcome.ALREADY_HIT, x, y, targetPlayer.getName(),
                        null, null, msg, toStateResponse(session, playerId));
            }

            shooter.incrementShotsHit();
            if (targetShip.isSunk()) {
                String sunkShipName = targetShip.getType().displayName();
                session.getCellMarkers().put(new Coord(x, y),
                        new CellMarker(x, y, session.getRoundNumber(), ShotOutcome.SUNK,
                                shooter.getName(), targetPlayer.getName()));

                String eliminatedName = null;
                if (targetPlayer.aliveShipsCount() == 0) {
                    targetPlayer.setEliminated(true);
                    shooter.incrementKills();
                    eliminatedName = targetPlayer.getName();
                }

                String msg = shooter.getName() + " versenkt " + targetPlayer.getName() + "s "
                        + sunkShipName + " bei " + coordLabel + "!"
                        + (eliminatedName != null ? " " + eliminatedName + " ist eliminiert!" : "");
                session.addLog("SUNK", msg);
                checkVictory(session);

                return new ShootResponse(ShotOutcome.SUNK, x, y, targetPlayer.getName(),
                        sunkShipName, eliminatedName, msg, toStateResponse(session, playerId));
            }

            session.getCellMarkers().put(new Coord(x, y),
                    new CellMarker(x, y, session.getRoundNumber(), ShotOutcome.HIT,
                            shooter.getName(), targetPlayer.getName()));
            String msg = shooter.getName() + " trifft bei " + coordLabel + " (" + targetPlayer.getName() + ")!";
            session.addLog("HIT", msg);
            return new ShootResponse(ShotOutcome.HIT, x, y, targetPlayer.getName(),
                    null, null, msg, toStateResponse(session, playerId));
        }
    }

    public GameStateResponse endTurn(String roomCode, String playerId) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            checkAndApplyTimeout(session);
            if (session.getPhase() == GamePhase.FINISHED) {
                return toStateResponse(session, playerId);
            }
            requireActiveTurnPlayer(session, playerId);
            if (!session.isHasShotThisTurn()) {
                throw new GameException(HttpStatus.CONFLICT, "Du musst zuerst schießen, bevor du deinen Zug beendest.");
            }

            advanceTurn(session, false);
            return toStateResponse(session, playerId);
        }
    }

    private void startTimer(GameSession session, int durationSeconds) {
        session.setTimerDurationSeconds(durationSeconds);
        session.setTimerDeadline(clock.instant().plusSeconds(durationSeconds));
    }

    private void checkAndApplyTimeout(GameSession session) {
        Instant deadline = session.getTimerDeadline();
        if (deadline == null || clock.instant().isBefore(deadline)) {
            return;
        }
        if (session.getPhase() == GamePhase.PLACEMENT) {
            startBattle(session, true);
        } else if (session.getPhase() == GamePhase.IN_PROGRESS) {
            advanceTurn(session, true);
        } else {
            session.clearTimer();
        }
    }

    private void startBattle(GameSession session, boolean fromTimeout) {
        if (fromTimeout) {
            for (Player p : session.getPlayers()) {
                p.setReady(true);
            }
            session.addLog("SYSTEM", "Zeit abgelaufen! Die Aufstellungsphase ist beendet – die Schiffe bleiben an ihren Positionen.");
        }
        session.setPhase(GamePhase.IN_PROGRESS);
        session.setRoundNumber(1);
        session.setCurrentTurnIndex(0);
        session.setHasShotThisTurn(false);
        session.setStormInset(0);
        for (Player p : session.getPlayers()) {
            p.resetTurnFlags();
            p.clearPlacementNotice();
        }
        Player first = session.getCurrentPlayer();
        startTimer(session, GameSession.TURN_DURATION_SECONDS);
        session.addLog("TURN", "Gefecht gestartet! Runde 1 – " + first.getName() + " ist am Zug.");
    }

    private void advanceTurn(GameSession session, boolean fromTimeout) {
        List<Player> players = session.getPlayers();
        int size = players.size();
        int prevIdx = session.getCurrentTurnIndex();
        Player prevPlayer = session.getCurrentPlayer();

        if (fromTimeout && prevPlayer != null) {
            session.addLog("TURN", "Zeit abgelaufen! Der Zug von " + prevPlayer.getName() + " wurde beendet.");
        }

        int nextIdx = prevIdx;
        boolean wrappedRound = false;

        for (int step = 1; step <= size; step++) {
            int candidate = (prevIdx + step) % size;
            if (candidate <= prevIdx) {
                wrappedRound = true;
            }
            if (!players.get(candidate).isEliminated()) {
                nextIdx = candidate;
                break;
            }
        }

        if (wrappedRound) {
            if (session.willStormShrinkAfterThisRound()) {
                applyStormShrink(session);
                checkVictory(session);
                if (session.getPhase() == GamePhase.FINISHED) {
                    return;
                }
                // Ensure nextIdx still points to an alive player if storm eliminated someone
                if (players.get(nextIdx).isEliminated()) {
                    for (int i = 0; i < size; i++) {
                        if (!players.get(i).isEliminated()) {
                            nextIdx = i;
                            break;
                        }
                    }
                }
            }
            session.setRoundNumber(session.getRoundNumber() + 1);
        }

        session.setCurrentTurnIndex(nextIdx);
        session.setHasShotThisTurn(false);
        Player nextPlayer = players.get(nextIdx);
        nextPlayer.resetTurnFlags();
        startTimer(session, GameSession.TURN_DURATION_SECONDS);
        session.addLog("TURN", "Runde " + session.getRoundNumber() + ": " + nextPlayer.getName() + " ist am Zug.");
    }

    public GameStateResponse rematch(String roomCode, String playerId) {
        GameSession session = getSessionOrThrow(roomCode);
        synchronized (session) {
            requireHost(session, playerId);
            if (session.getPhase() != GamePhase.FINISHED) {
                throw new GameException(HttpStatus.CONFLICT, "Rematch erst nach Spielende möglich.");
            }
            session.resetForRematch();
            session.addLog("SYSTEM", "Neues Gefecht vorbereitet! Zurück in der Lobby.");
            return toStateResponse(session, playerId);
        }
    }

    private void applyStormShrink(GameSession session) {
        int nextInset = session.getStormInset() + 1;
        session.setStormInset(nextInset);
        int safeMin = nextInset;
        int safeMax = session.getGridSize() - 1 - nextInset;
        session.addLog("STORM", "Der Battle-Royale-Sturm zieht sich zusammen! Sichere Zone: "
                + formatCoord(safeMin, safeMin) + " bis " + formatCoord(safeMax, safeMax) + ".");

        for (Player player : session.getPlayers()) {
            if (player.isEliminated()) {
                continue;
            }
            for (Ship ship : player.getShips()) {
                if (ship.isSunk()) {
                    continue;
                }
                if (ship.damageFurthestOutsideSegment(c -> session.distanceOutsideSafeZone(c.x(), c.y(), nextInset))) {
                    if (ship.isSunk()) {
                        session.addLog("STORM", player.getName() + "s "
                                + ship.getType().displayName() + " wurde vom Sturm versenkt!");
                    } else {
                        session.addLog("STORM", player.getName() + "s "
                                + ship.getType().displayName() + " erleidet Sturmschaden!");
                    }
                }
            }
            if (player.aliveShipsCount() == 0) {
                player.setEliminated(true);
                session.addLog("STORM", player.getName() + " wurde durch den Sturm eliminiert!");
            }
        }
    }

    private void checkVictory(GameSession session) {
        List<Player> alive = session.getPlayers().stream()
                .filter(p -> !p.isEliminated() && p.aliveShipsCount() > 0)
                .toList();

        if (alive.size() == 1) {
            Player winner = alive.get(0);
            session.setPhase(GamePhase.FINISHED);
            session.setWinnerId(winner.getId());
            session.clearTimer();
            session.addLog("VICTORY", winner.getName() + " gewinnt das Battle Royale!");
        } else if (alive.isEmpty() && !session.getPlayers().isEmpty()) {
            Player winner = session.getPlayers().stream()
                    .max(Comparator.comparingInt(Player::getKills).thenComparingInt(Player::getShotsHit))
                    .orElse(session.getPlayers().get(0));
            session.setPhase(GamePhase.FINISHED);
            session.setWinnerId(winner.getId());
            session.clearTimer();
            session.addLog("VICTORY", winner.getName() + " gewinnt nach dem Sturm-Showdown!");
        }
    }

    private void placeFleetRandomly(GameSession session, Player player, Set<Coord> occupied) {
        int gridSize = session.getGridSize();
        for (int idx = 0; idx < FLEET_TEMPLATE.size(); idx++) {
            ShipType type = FLEET_TEMPLATE.get(idx);
            String shipId = player.getId() + "-ship-" + (idx + 1);
            Ship placed = tryPlaceShipRandomly(gridSize, shipId, player.getId(), type, occupied);
            player.getShips().add(placed);
            occupied.addAll(placed.cells());
        }
    }

    private Ship tryPlaceShipRandomly(int gridSize, String shipId, String ownerId, ShipType type, Set<Coord> occupied) {
        int len = type.length();
        for (int attempt = 0; attempt < 500; attempt++) {
            Orientation orientation = random.nextBoolean() ? Orientation.HORIZONTAL : Orientation.VERTICAL;
            int maxX = orientation == Orientation.HORIZONTAL ? gridSize - len : gridSize - 1;
            int maxY = orientation == Orientation.VERTICAL ? gridSize - len : gridSize - 1;
            int x = random.nextInt(maxX + 1);
            int y = random.nextInt(maxY + 1);

            List<Coord> cells = Ship.computeCells(x, y, orientation, len);
            if (cells.stream().noneMatch(occupied::contains)) {
                return new Ship(shipId, ownerId, type, x, y, orientation);
            }
        }

        // Deterministic fallback scan so placement always succeeds on valid grid sizes
        for (Orientation orientation : Orientation.values()) {
            int maxX = orientation == Orientation.HORIZONTAL ? gridSize - len : gridSize - 1;
            int maxY = orientation == Orientation.VERTICAL ? gridSize - len : gridSize - 1;
            for (int y = 0; y <= maxY; y++) {
                for (int x = 0; x <= maxX; x++) {
                    List<Coord> cells = Ship.computeCells(x, y, orientation, len);
                    if (cells.stream().noneMatch(occupied::contains)) {
                        return new Ship(shipId, ownerId, type, x, y, orientation);
                    }
                }
            }
        }
        throw new GameException(HttpStatus.INTERNAL_SERVER_ERROR, "Kein Platz für weitere Schiffe auf dem Spielfeld.");
    }

    private void validatePlacementCells(
            GameSession session, Player placingPlayer, List<Coord> cells, String ignoreShipId) {
        int gridSize = session.getGridSize();
        for (Coord c : cells) {
            if (c.x() < 0 || c.y() < 0 || c.x() >= gridSize || c.y() >= gridSize) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Schiff liegt außerhalb des Spielfelds.");
            }
        }
        boolean occupied = false;
        Set<Player> affectedOthers = new LinkedHashSet<>();
        for (Player other : session.getPlayers()) {
            for (Ship otherShip : other.getShips()) {
                if (otherShip.isSunk() || otherShip.getId().equals(ignoreShipId)) {
                    continue;
                }
                for (Coord c : cells) {
                    if (otherShip.occupies(c.x(), c.y())) {
                        occupied = true;
                        if (!other.getId().equals(placingPlayer.getId())) {
                            affectedOthers.add(other);
                        }
                        break;
                    }
                }
            }
        }
        if (occupied) {
            if (!affectedOthers.isEmpty()) {
                for (Player other : affectedOthers) {
                    other.setPlacementNotice(
                            "Ein anderer Spieler hat versucht, ein Schiff auf einem deiner Schiffe zu platzieren.");
                }
                session.touch();
            }
            throw new GameException(HttpStatus.CONFLICT, "Dieses Feld ist bereits durch ein anderes Schiff belegt.");
        }
    }

    private void validateMovementCells(GameSession session, List<Coord> cells, String ignoreShipId) {
        int gridSize = session.getGridSize();
        for (Coord c : cells) {
            if (c.x() < 0 || c.y() < 0 || c.x() >= gridSize || c.y() >= gridSize) {
                throw new GameException(HttpStatus.BAD_REQUEST, "Bewegung außerhalb des Spielfelds nicht möglich.");
            }
        }
        Set<Coord> occupied = collectOccupiedCells(session, ignoreShipId, null);
        for (Coord c : cells) {
            if (occupied.contains(c)) {
                throw new GameException(HttpStatus.CONFLICT, "Kurs blockiert: Zielfeld wird von einem Schiff belegt.");
            }
        }
    }

    private Set<Coord> collectOccupiedCells(GameSession session, String ignoreShipId, String ignorePlayerId) {
        Set<Coord> occupied = new HashSet<>();
        for (Player p : session.getPlayers()) {
            if (ignorePlayerId != null && p.getId().equals(ignorePlayerId)) {
                continue;
            }
            for (Ship s : p.getShips()) {
                if (s.isSunk() || (ignoreShipId != null && s.getId().equals(ignoreShipId))) {
                    continue;
                }
                occupied.addAll(s.cells());
            }
        }
        return occupied;
    }

    private HitTarget findEnemyShipAt(GameSession session, String shooterId, int x, int y) {
        for (Player p : session.getPlayers()) {
            if (p.getId().equals(shooterId) || p.isEliminated()) {
                continue;
            }
            for (Ship s : p.getShips()) {
                if (s.isSunk()) {
                    continue;
                }
                int segIdx = s.segmentIndexAt(x, y);
                if (segIdx != -1) {
                    return new HitTarget(p, s, segIdx);
                }
            }
        }
        return null;
    }

    private GameSession getSessionOrThrow(String roomCode) {
        String normalized = roomCode == null ? "" : roomCode.trim().toUpperCase();
        GameSession session = sessions.get(normalized);
        if (session == null) {
            throw new GameException(HttpStatus.NOT_FOUND, "Spielraum '" + normalized + "' wurde nicht gefunden.");
        }
        return session;
    }

    private Player requirePlayer(GameSession session, String playerId) {
        if (playerId == null || playerId.isBlank()) {
            throw new GameException(HttpStatus.BAD_REQUEST, "playerId fehlt.");
        }
        return session.findPlayer(playerId)
                .orElseThrow(() -> new GameException(HttpStatus.NOT_FOUND, "Spieler nicht in diesem Raum gefunden."));
    }

    private void requireHost(GameSession session, String playerId) {
        requirePlayer(session, playerId);
        if (!session.getHostId().equals(playerId)) {
            throw new GameException(HttpStatus.FORBIDDEN, "Nur der Host darf diese Aktion ausführen.");
        }
    }

    private Player requireActiveTurnPlayer(GameSession session, String playerId) {
        if (session.getPhase() != GamePhase.IN_PROGRESS) {
            throw new GameException(HttpStatus.CONFLICT, "Das Gefecht läuft derzeit nicht.");
        }
        Player player = requirePlayer(session, playerId);
        Player current = session.getCurrentPlayer();
        if (current == null || !current.getId().equals(player.getId())) {
            throw new GameException(HttpStatus.CONFLICT, "Du bist gerade nicht am Zug.");
        }
        if (player.isEliminated()) {
            throw new GameException(HttpStatus.FORBIDDEN, "Eliminierte Spieler können nicht mehr handeln.");
        }
        return player;
    }

    private String sanitizeName(String raw) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.isEmpty()) {
            throw new GameException(HttpStatus.BAD_REQUEST, "Spielername darf nicht leer sein.");
        }
        return trimmed.length() > 20 ? trimmed.substring(0, 20) : trimmed;
    }

    private String generateUniqueRoomCode() {
        for (int attempt = 0; attempt < 100; attempt++) {
            StringBuilder sb = new StringBuilder(5);
            for (int i = 0; i < 5; i++) {
                sb.append(ROOM_ALPHABET.charAt(random.nextInt(ROOM_ALPHABET.length())));
            }
            String code = sb.toString();
            if (!sessions.containsKey(code)) {
                return code;
            }
        }
        throw new GameException(HttpStatus.INTERNAL_SERVER_ERROR, "Konnte keinen Raumcode erzeugen.");
    }

    private String formatCoord(int x, int y) {
        char col = (char) ('A' + x);
        return col + String.valueOf(y + 1);
    }

    private GameStateResponse toStateResponse(GameSession session, String viewerId) {
        Player current = session.getCurrentPlayer();
        String winnerName = session.getWinnerId() == null ? null : session.findPlayer(session.getWinnerId())
                .map(Player::getName).orElse(null);

        List<PlayerPublicDto> playerDtos = session.getPlayers().stream()
                .map(p -> new PlayerPublicDto(
                        p.getId(),
                        p.getName(),
                        p.getColor(),
                        p.getId().equals(session.getHostId()),
                        p.isReady(),
                        p.isEliminated(),
                        p.aliveShipsCount(),
                        p.getShips().size(),
                        p.totalHp(),
                        p.maxHp(),
                        p.getKills(),
                        p.getShotsFired(),
                        p.getShotsHit()
                ))
                .toList();

        List<ShipDto> myShips = viewerId == null ? List.of() : session.findPlayer(viewerId)
                .map(p -> p.getShips().stream().map(this::toShipDto).toList())
                .orElse(List.of());

        List<ShipDto> revealedShips = session.getPhase() == GamePhase.FINISHED
                ? session.getPlayers().stream()
                        .filter(p -> viewerId == null || !p.getId().equals(viewerId))
                        .flatMap(p -> p.getShips().stream().map(this::toShipDto))
                        .toList()
                : List.of();

        List<CellMarkerDto> markers = session.getCellMarkers().values().stream()
                .map(m -> new CellMarkerDto(m.x(), m.y(), m.round(), m.outcome(), m.shooterName(), m.targetName()))
                .toList();

        List<CombatLogDto> logs = session.getCombatLog().stream()
                .map(e -> new CombatLogDto(e.id(), e.round(), e.type(), e.message()))
                .toList();

        int inset = session.getStormInset();
        ZoneDto zone = new ZoneDto(
                session.isStormEnabled(),
                inset,
                session.willStormShrinkAfterThisRound(),
                inset,
                session.getGridSize() - 1 - inset
        );

        Long timerRemainingMs = null;
        Integer timerDurationSeconds = null;
        if (session.getTimerDeadline() != null
                && (session.getPhase() == GamePhase.PLACEMENT || session.getPhase() == GamePhase.IN_PROGRESS)) {
            long remaining = Duration.between(clock.instant(), session.getTimerDeadline()).toMillis();
            timerRemainingMs = Math.max(0L, remaining);
            timerDurationSeconds = session.getTimerDurationSeconds();
        }

        PlacementNoticeDto placementNotice = viewerId == null ? null : session.findPlayer(viewerId)
                .map(Player::getPlacementNotice)
                .map(n -> new PlacementNoticeDto(n.id(), n.message()))
                .orElse(null);

        return new GameStateResponse(
                session.getRoomCode(),
                session.getPhase(),
                session.getGridSize(),
                session.getMaxPlayers(),
                session.getRoundNumber(),
                session.getHostId(),
                current != null ? current.getId() : null,
                current != null ? current.getName() : null,
                session.isHasShotThisTurn(),
                session.getWinnerId(),
                winnerName,
                zone,
                playerDtos,
                myShips,
                revealedShips,
                markers,
                logs,
                timerRemainingMs,
                timerDurationSeconds,
                placementNotice
        );
    }

    private ShipDto toShipDto(Ship s) {
        return new ShipDto(
                s.getId(),
                s.getOwnerId(),
                s.getType(),
                s.getType().displayName(),
                s.getType().length(),
                s.getX(),
                s.getY(),
                s.getOrientation(),
                s.damagedFlags(),
                s.isSunk(),
                s.isMovedThisTurn()
        );
    }

    private record HitTarget(Player player, Ship ship, int segmentIndex) {
    }
}
