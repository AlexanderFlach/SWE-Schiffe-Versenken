package com.battleship.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.battleship.backend.domain.Coord;
import com.battleship.backend.domain.Direction;
import com.battleship.backend.domain.GamePhase;
import com.battleship.backend.domain.Orientation;
import com.battleship.backend.domain.ShotOutcome;
import com.battleship.backend.dto.CreateGameRequest;
import com.battleship.backend.dto.GameStateResponse;
import com.battleship.backend.dto.JoinGameRequest;
import com.battleship.backend.dto.JoinGameResponse;
import com.battleship.backend.dto.MoveShipRequest;
import com.battleship.backend.dto.PlaceShipRequest;
import com.battleship.backend.dto.RotateShipRequest;
import com.battleship.backend.dto.ShipDto;
import com.battleship.backend.dto.ShootRequest;
import com.battleship.backend.dto.ShootResponse;
import com.battleship.backend.exception.GameException;
import com.battleship.backend.service.GameService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class GameServiceTest {

    @Test
    void requiresAtLeastTwoPlayersToStart() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, true));

        GameException ex = assertThrows(GameException.class,
                () -> service.startPlacement(p1.roomCode(), p1.playerId()));
        assertTrue(ex.getMessage().contains("Mindestens 2 Spieler"));
    }

    @Test
    void fullTurnCycleMoveAllThreeShipsAndShootAndWin() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, false));
        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        GameStateResponse placement = service.startPlacement(code, p1.playerId());
        assertEquals(GamePhase.PLACEMENT, placement.phase());
        assertEquals(3, placement.myShips().size());

        service.setReady(code, p1.playerId(), true);
        GameStateResponse started = service.setReady(code, p2.playerId(), true);
        assertEquals(GamePhase.IN_PROGRESS, started.phase());
        assertEquals(p1.playerId(), started.currentTurnPlayerId());
        assertTrue(started.revealedShips().isEmpty());

        List<ShipDto> p1Ships = service.getState(code, p1.playerId()).myShips();
        List<ShipDto> p2Ships = service.getState(code, p2.playerId()).myShips();

        // Alice moves all 3 ships once in a valid free direction
        for (ShipDto ship : p1Ships) {
            boolean moved = false;
            for (Direction dir : Direction.values()) {
                try {
                    service.moveShip(code, p1.playerId(), new MoveShipRequest(ship.id(), dir));
                    moved = true;
                    break;
                } catch (GameException ignored) {
                    // Try another direction if blocked
                }
            }
            assertTrue(moved, "Expected at least one valid move direction for ship " + ship.id());
        }

        // Moving a ship a second time in the same turn is rejected
        assertThrows(GameException.class,
                () -> service.moveShip(code, p1.playerId(), new MoveShipRequest(p1Ships.get(0).id(), Direction.DOWN)));

        // Alice cannot end turn before shooting
        assertThrows(GameException.class, () -> service.endTurn(code, p1.playerId()));

        // Alice cannot shoot her own ship
        ShipDto p1UpdatedShip0 = service.getState(code, p1.playerId()).myShips().get(0);
        assertThrows(GameException.class, () -> service.shoot(code, p1.playerId(),
                new ShootRequest(p1UpdatedShip0.x(), p1UpdatedShip0.y())));

        // Collect all Bob ship coordinates and sink them turn by turn
        List<Coord> bobCells = new ArrayList<>();
        for (ShipDto s : p2Ships) {
            bobCells.addAll(cellsOf(s));
        }
        assertEquals(10, bobCells.size());

        // Find an empty water cell for Bob to shoot safely
        Set<Coord> allShipCoords = new HashSet<>(bobCells);
        for (ShipDto s : service.getState(code, p1.playerId()).myShips()) {
            allShipCoords.addAll(cellsOf(s));
        }
        Coord safeWater = null;
        for (int y = 0; y < 12 && safeWater == null; y++) {
            for (int x = 0; x < 12; x++) {
                Coord c = new Coord(x, y);
                if (!allShipCoords.contains(c)) {
                    safeWater = c;
                    break;
                }
            }
        }
        assertNotNull(safeWater);

        GameStateResponse latest = started;
        int sunkCount = 0;
        for (Coord target : bobCells) {
            ShootResponse shot = service.shoot(code, p1.playerId(), new ShootRequest(target.x(), target.y()));
            latest = shot.state();
            if (shot.outcome() == ShotOutcome.SUNK) {
                sunkCount++;
            } else {
                assertEquals(ShotOutcome.HIT, shot.outcome());
            }

            if (latest.phase() != GamePhase.FINISHED) {
                service.endTurn(code, p1.playerId());
                ShootResponse bobShot = service.shoot(code, p2.playerId(),
                        new ShootRequest(safeWater.x(), safeWater.y()));
                assertEquals(ShotOutcome.MISS, bobShot.outcome());
                latest = service.endTurn(code, p2.playerId());
            }
        }

        assertEquals(3, sunkCount);
        assertEquals(GamePhase.FINISHED, latest.phase());
        assertEquals(p1.playerId(), latest.winnerId());
        assertEquals("Alice", latest.winnerName());
        assertEquals(3, latest.revealedShips().size());
    }

    @Test
    void shipMovementPreventsCollisionsAndStormDamagesOuterShips() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 10, 2, true));
        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        service.startPlacement(code, p1.playerId());

        // Park all 6 ships in rows y = 6..9 so rows y = 0..5 are 100% free
        List<ShipDto> p1Ships = service.getState(code, p1.playerId()).myShips();
        List<ShipDto> p2Ships = service.getState(code, p2.playerId()).myShips();
        for (ShipDto s : p1Ships) {
            parkShipInBottomRows(service, code, p1.playerId(), s.id());
        }
        for (ShipDto s : p2Ships) {
            parkShipInBottomRows(service, code, p2.playerId(), s.id());
        }

        // Now set exact test layout in y = 0..5:
        // P1: ship 0 (len 5) at (0,0) (storm border), ship 1 (len 3) at (2,2), ship 2 (len 2) at (3,4)
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(0).id(), 0, 0, Orientation.HORIZONTAL));
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(1).id(), 2, 2, Orientation.HORIZONTAL));
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(2).id(), 3, 4, Orientation.HORIZONTAL));

        // P2: ship 0 (len 5) at (5,2) right next to P1 ship 1
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(0).id(), 5, 2, Orientation.HORIZONTAL));
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(1).id(), 6, 4, Orientation.HORIZONTAL));
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(2).id(), 6, 5, Orientation.HORIZONTAL));

        service.setReady(code, p1.playerId(), true);
        service.setReady(code, p2.playerId(), true);

        // P1 ship 1 at (2,2)-(4,2) cannot move RIGHT into (5,2) occupied by Bob's ship!
        assertThrows(GameException.class,
                () -> service.moveShip(code, p1.playerId(), new MoveShipRequest(p1Ships.get(1).id(), Direction.RIGHT)));

        // P1 ship 2 at (3,4)-(4,4) CAN rotate to vertical (3,4)-(3,5)
        GameStateResponse afterRotate = service.rotateShip(code, p1.playerId(), new RotateShipRequest(p1Ships.get(2).id()));
        ShipDto rotated = afterRotate.myShips().stream()
                .filter(s -> s.id().equals(p1Ships.get(2).id()))
                .findFirst().orElseThrow();
        assertEquals(Orientation.VERTICAL, rotated.orientation());

        // Play 3 full rounds so storm shrinks after Round 3
        for (int r = 1; r <= 3; r++) {
            service.shoot(code, p1.playerId(), new ShootRequest(9, r));
            service.endTurn(code, p1.playerId());
            service.shoot(code, p2.playerId(), new ShootRequest(0, 9 - r));
            service.endTurn(code, p2.playerId());
        }

        GameStateResponse round4 = service.getState(code, p1.playerId());
        assertEquals(4, round4.roundNumber());
        assertEquals(1, round4.zone().stormInset());

        // P1 ship 0 at (0,0) was outside safe zone [1..8] and must have taken 1 storm damage
        ShipDto borderShip = round4.myShips().stream()
                .filter(s -> s.id().equals(p1Ships.get(0).id()))
                .findFirst().orElseThrow();
        assertTrue(borderShip.damaged().get(0));
    }

    @Test
    void stormDamagesFurthestOutsideSegmentAndLeavesSafeSegmentsIntact() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 10, 2, true));
        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        service.startPlacement(code, p1.playerId());

        List<ShipDto> p1Ships = service.getState(code, p1.playerId()).myShips();
        List<ShipDto> p2Ships = service.getState(code, p2.playerId()).myShips();
        for (ShipDto s : p1Ships) {
            parkShipInBottomRows(service, code, p1.playerId(), s.id());
        }
        for (ShipDto s : p2Ships) {
            parkShipInBottomRows(service, code, p2.playerId(), s.id());
        }

        // P1:
        // ship 0 (len 5) at (5,2)-(9,2): right end (9,2) will be hit by P2 before storm shrinks
        // ship 1 (len 3) at (4,7)-(4,9): bottom end (4,9) enters storm at inset 1
        // ship 2 (len 2) at (2,3)-(3,3): completely safe
        // P2:
        // ship 0 (len 5) at (5,5)-(9,5): right end (9,5) enters storm at inset 1
        // ship 1 (len 3) at (6,4)-(8,4): safe at inset 1, will move RIGHT to (7,4)-(9,4) in Round 4
        // ship 2 (len 2) at (2,4)-(3,4): completely safe
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(0).id(), 5, 2, Orientation.HORIZONTAL));
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(2).id(), 2, 3, Orientation.HORIZONTAL));
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(0).id(), 5, 5, Orientation.HORIZONTAL));
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(1).id(), 6, 4, Orientation.HORIZONTAL));
        service.placeShip(code, p2.playerId(), new PlaceShipRequest(p2Ships.get(2).id(), 2, 4, Orientation.HORIZONTAL));
        service.placeShip(code, p1.playerId(), new PlaceShipRequest(p1Ships.get(1).id(), 4, 7, Orientation.VERTICAL));

        service.setReady(code, p1.playerId(), true);
        service.setReady(code, p2.playerId(), true);

        // Round 1..3: P2 shoots P1's (9,2) in Round 1 so the only outside segment of P1 ship 0 is already damaged
        for (int r = 1; r <= 3; r++) {
            service.shoot(code, p1.playerId(), new ShootRequest(0, r));
            service.endTurn(code, p1.playerId());
            int targetX = (r == 1) ? 9 : 0;
            int targetY = (r == 1) ? 2 : 9 - r;
            service.shoot(code, p2.playerId(), new ShootRequest(targetX, targetY));
            service.endTurn(code, p2.playerId());
        }

        // After Round 3 (inset = 1, safe zone [1..8]):
        GameStateResponse p1Round4 = service.getState(code, p1.playerId());
        GameStateResponse p2Round4 = service.getState(code, p2.playerId());

        // P2 ship 0 at (5,5)-(9,5): only rightmost segment (index 4) took storm damage
        ShipDto p2RightBorderShip = findShip(p2Round4.myShips(), p2Ships.get(0).id());
        assertEquals(List.of(false, false, false, false, true), p2RightBorderShip.damaged());

        // P1 ship 1 at (4,7)-(4,9): only bottom segment (index 2) took storm damage
        ShipDto p1BottomBorderShip = findShip(p1Round4.myShips(), p1Ships.get(1).id());
        assertEquals(List.of(false, false, true), p1BottomBorderShip.damaged());

        // P1 ship 0 at (5,2)-(9,2): outside segment (9,2) was already damaged -> safe segments stay intact
        ShipDto p1AlreadyDamagedOutside = findShip(p1Round4.myShips(), p1Ships.get(0).id());
        assertEquals(List.of(false, false, false, false, true), p1AlreadyDamagedOutside.damaged());

        // Round 4..5: P2 moves ship 1 RIGHT from (6,4)-(8,4) to (7,4)-(9,4), so at inset=2 (safe [2..7])
        // segment 1 is at dist 1 and segment 2 is at dist 2. Segment index 2 (dist 2) must take damage first.
        for (int r = 4; r <= 5; r++) {
            service.shoot(code, p1.playerId(), new ShootRequest(1, r));
            service.endTurn(code, p1.playerId());
            if (r == 4) {
                service.moveShip(code, p2.playerId(), new MoveShipRequest(p2Ships.get(1).id(), Direction.RIGHT));
            }
            service.shoot(code, p2.playerId(), new ShootRequest(1, 9 - r));
            service.endTurn(code, p2.playerId());
        }

        GameStateResponse p2Round6 = service.getState(code, p2.playerId());
        assertEquals(2, p2Round6.zone().stormInset());
        ShipDto p2DepthShip = findShip(p2Round6.myShips(), p2Ships.get(1).id());
        assertEquals(List.of(false, false, true), p2DepthShip.damaged());
    }

    private ShipDto findShip(List<ShipDto> ships, String shipId) {
        return ships.stream()
                .filter(s -> s.id().equals(shipId))
                .findFirst()
                .orElseThrow();
    }

    @Test
    void placementNeverOverlapsAcrossSixPlayers() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("P1", 12, 6, true));
        String code = p1.roomCode();
        JoinGameResponse p2 = service.joinGame(code, new JoinGameRequest("P2"));
        JoinGameResponse p3 = service.joinGame(code, new JoinGameRequest("P3"));
        JoinGameResponse p4 = service.joinGame(code, new JoinGameRequest("P4"));
        JoinGameResponse p5 = service.joinGame(code, new JoinGameRequest("P5"));
        JoinGameResponse p6 = service.joinGame(code, new JoinGameRequest("P6"));

        service.startPlacement(code, p1.playerId());

        Set<Coord> allCoords = new HashSet<>();
        for (JoinGameResponse p : List.of(p1, p2, p3, p4, p5, p6)) {
            List<ShipDto> ships = service.getState(code, p.playerId()).myShips();
            assertEquals(3, ships.size());
            for (ShipDto s : ships) {
                for (Coord c : cellsOf(s)) {
                    assertNotNull(s.id());
                    assertTrue(allCoords.add(c), "Overlap detected at " + c.x() + "," + c.y());
                }
            }
        }
        assertEquals(6 * 10, allCoords.size());
    }

    @Test
    void placementTimerStartsAt60SecondsAndKeepsShipsWhereTheyAreOnExpiry() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-27T12:00:00Z"));
        GameService service = new GameService(clock);
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, true));
        assertNull(p1.state().timerDurationSeconds());
        assertNull(p1.state().timerRemainingMs());

        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        GameStateResponse placement = service.startPlacement(code, p1.playerId());
        assertEquals(GamePhase.PLACEMENT, placement.phase());
        assertEquals(60, placement.timerDurationSeconds());
        assertEquals(60_000L, placement.timerRemainingMs());

        List<ShipDto> p1ShipsBefore = service.getState(code, p1.playerId()).myShips();
        List<ShipDto> p2ShipsBefore = service.getState(code, p2.playerId()).myShips();

        // Advance 25 seconds: still in PLACEMENT with 35s left
        clock.advance(Duration.ofSeconds(25));
        GameStateResponse midPlacement = service.getState(code, p1.playerId());
        assertEquals(GamePhase.PLACEMENT, midPlacement.phase());
        assertEquals(35_000L, midPlacement.timerRemainingMs());

        // Advance remaining 35 seconds: placement ends and ships remain where they are
        clock.advance(Duration.ofSeconds(35));
        GameStateResponse afterExpiry = service.getState(code, p1.playerId());
        assertEquals(GamePhase.IN_PROGRESS, afterExpiry.phase());
        assertEquals(p1.playerId(), afterExpiry.currentTurnPlayerId());
        assertEquals(30, afterExpiry.timerDurationSeconds());
        assertEquals(30_000L, afterExpiry.timerRemainingMs());

        assertEquals(shipPositions(p1ShipsBefore), shipPositions(afterExpiry.myShips()));
        assertEquals(shipPositions(p2ShipsBefore), shipPositions(service.getState(code, p2.playerId()).myShips()));
        assertTrue(afterExpiry.players().stream().allMatch(p -> p.ready()));
    }

    @Test
    void turnTimerRunsPerPlayerAndEndsTurnWithoutShootingOnExpiry() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-27T12:00:00Z"));
        GameService service = new GameService(clock);
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, false));
        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        service.startPlacement(code, p1.playerId());
        service.setReady(code, p1.playerId(), true);
        GameStateResponse started = service.setReady(code, p2.playerId(), true);
        assertEquals(GamePhase.IN_PROGRESS, started.phase());
        assertEquals(p1.playerId(), started.currentTurnPlayerId());
        assertEquals(30, started.timerDurationSeconds());
        assertEquals(30_000L, started.timerRemainingMs());

        // Alice wastes 12 seconds
        clock.advance(Duration.ofSeconds(12));
        assertEquals(18_000L, service.getState(code, p1.playerId()).timerRemainingMs());

        // Alice's 30s timer expires without shooting -> automatically switches to Bob with a fresh 30s timer
        clock.advance(Duration.ofSeconds(18));
        GameStateResponse bobTurn = service.getState(code, p2.playerId());
        assertEquals(p2.playerId(), bobTurn.currentTurnPlayerId());
        assertFalse(bobTurn.hasShotThisTurn());
        assertEquals(30, bobTurn.timerDurationSeconds());
        assertEquals(30_000L, bobTurn.timerRemainingMs());

        // Alice can no longer act
        assertThrows(GameException.class, () -> service.shoot(code, p1.playerId(), new ShootRequest(0, 0)));

        // Bob's 30s timer also expires -> wraps to round 2 and back to Alice with a fresh 30s timer
        clock.advance(Duration.ofSeconds(31));
        GameStateResponse round2Alice = service.getState(code, p1.playerId());
        assertEquals(2, round2Alice.roundNumber());
        assertEquals(p1.playerId(), round2Alice.currentTurnPlayerId());
        assertEquals(30, round2Alice.timerDurationSeconds());
        assertEquals(30_000L, round2Alice.timerRemainingMs());
    }

    @Test
    void manualEndTurnResetsTurnTimerTo30Seconds() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-27T12:00:00Z"));
        GameService service = new GameService(clock);
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, false));
        JoinGameResponse p2 = service.joinGame(p1.roomCode(), new JoinGameRequest("Bob"));
        String code = p1.roomCode();

        service.startPlacement(code, p1.playerId());
        service.setReady(code, p1.playerId(), true);
        service.setReady(code, p2.playerId(), true);

        // Find a safe water cell for Alice
        Set<Coord> occupied = new HashSet<>();
        for (ShipDto s : service.getState(code, p1.playerId()).myShips()) {
            occupied.addAll(cellsOf(s));
        }
        Coord safeCell = null;
        for (int y = 0; y < 12 && safeCell == null; y++) {
            for (int x = 0; x < 12; x++) {
                Coord c = new Coord(x, y);
                if (!occupied.contains(c)) {
                    safeCell = c;
                    break;
                }
            }
        }
        assertNotNull(safeCell);

        clock.advance(Duration.ofSeconds(20));
        service.shoot(code, p1.playerId(), new ShootRequest(safeCell.x(), safeCell.y()));
        GameStateResponse nextTurn = service.endTurn(code, p1.playerId());
        assertEquals(p2.playerId(), nextTurn.currentTurnPlayerId());
        assertEquals(30, nextTurn.timerDurationSeconds());
        assertEquals(30_000L, nextTurn.timerRemainingMs());
    }

    @Test
    void placementCollisionNotifiesAffectedOtherPlayerOnly() {
        GameService service = new GameService();
        JoinGameResponse p1 = service.createGame(new CreateGameRequest("Alice", 12, 4, false));
        String code = p1.roomCode();
        JoinGameResponse p2 = service.joinGame(code, new JoinGameRequest("Bob"));
        JoinGameResponse p3 = service.joinGame(code, new JoinGameRequest("Charlie"));

        service.startPlacement(code, p1.playerId());

        assertNull(service.getState(code, p1.playerId()).placementNotice());
        assertNull(service.getState(code, p2.playerId()).placementNotice());
        assertNull(service.getState(code, p3.playerId()).placementNotice());

        ShipDto aliceShip = service.getState(code, p1.playerId()).myShips().get(0);
        List<ShipDto> bobShips = service.getState(code, p2.playerId()).myShips();
        ShipDto bobScout = bobShips.get(2);
        ShipDto bobOther = bobShips.get(0);

        // Bob tries to place his ship onto Alice's ship -> rejected and ONLY Alice is notified
        GameException ex = assertThrows(GameException.class, () -> service.placeShip(
                code, p2.playerId(), new PlaceShipRequest(bobScout.id(), aliceShip.x(), aliceShip.y(), aliceShip.orientation())));
        assertEquals("Dieses Feld ist bereits durch ein anderes Schiff belegt.", ex.getMessage());

        GameStateResponse aliceState = service.getState(code, p1.playerId());
        assertNotNull(aliceState.placementNotice());
        assertEquals(1L, aliceState.placementNotice().id());
        assertEquals(
                "Ein anderer Spieler hat versucht, ein Schiff auf einem deiner Schiffe zu platzieren.",
                aliceState.placementNotice().message());
        assertNull(service.getState(code, p2.playerId()).placementNotice());
        assertNull(service.getState(code, p3.playerId()).placementNotice());

        // Bob tries to overlap his OWN ship -> rejected, Alice is NOT notified again
        assertThrows(GameException.class, () -> service.placeShip(
                code, p2.playerId(), new PlaceShipRequest(bobScout.id(), bobOther.x(), bobOther.y(), bobOther.orientation())));
        assertEquals(1L, service.getState(code, p1.playerId()).placementNotice().id());
        assertNull(service.getState(code, p2.playerId()).placementNotice());

        // Bob tries to place onto Alice's ship a second time -> Alice's notice id increments
        assertThrows(GameException.class, () -> service.placeShip(
                code, p2.playerId(), new PlaceShipRequest(bobScout.id(), aliceShip.x(), aliceShip.y(), aliceShip.orientation())));
        assertEquals(2L, service.getState(code, p1.playerId()).placementNotice().id());

        // Starting the battle clears placement notices
        service.setReady(code, p1.playerId(), true);
        service.setReady(code, p2.playerId(), true);
        service.setReady(code, p3.playerId(), true);
        assertNull(service.getState(code, p1.playerId()).placementNotice());
    }

    private List<String> shipPositions(List<ShipDto> ships) {
        return ships.stream()
                .map(s -> s.id() + "@" + s.x() + "," + s.y() + ":" + s.orientation())
                .toList();
    }

    private static final class MutableClock extends Clock {
        private Instant current;
        private final ZoneId zone;

        private MutableClock(Instant initial) {
            this(initial, ZoneOffset.UTC);
        }

        private MutableClock(Instant initial, ZoneId zone) {
            this.current = initial;
            this.zone = zone;
        }

        void advance(Duration duration) {
            this.current = this.current.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return new MutableClock(current, zone);
        }

        @Override
        public Instant instant() {
            return current;
        }
    }

    private void parkShipInBottomRows(GameService service, String code, String playerId, String shipId) {
        for (int y = 6; y <= 9; y++) {
            for (int x = 0; x <= 7; x++) {
                try {
                    service.placeShip(code, playerId, new PlaceShipRequest(shipId, x, y, Orientation.HORIZONTAL));
                    return;
                } catch (GameException ignored) {
                    // Try next slot
                }
            }
        }
        throw new AssertionError("Could not park ship " + shipId);
    }

    private List<Coord> cellsOf(ShipDto s) {
        List<Coord> list = new ArrayList<>();
        for (int i = 0; i < s.length(); i++) {
            int cx = s.orientation() == Orientation.HORIZONTAL ? s.x() + i : s.x();
            int cy = s.orientation() == Orientation.VERTICAL ? s.y() + i : s.y();
            list.add(new Coord(cx, cy));
        }
        return list;
    }
}
