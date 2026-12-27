package com.battleship.backend.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public class Player {
    private final String id;
    private final String name;
    private final String color;
    private boolean ready;
    private boolean eliminated;
    private int kills;
    private int shotsFired;
    private int shotsHit;
    private final List<Ship> ships = new ArrayList<>();
    private long nextPlacementNoticeId = 1;
    private PlacementNotice placementNotice;

    public Player(String id, String name, String color) {
        this.id = id;
        this.name = name;
        this.color = color;
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getColor() {
        return color;
    }

    public boolean isReady() {
        return ready;
    }

    public void setReady(boolean ready) {
        this.ready = ready;
    }

    public boolean isEliminated() {
        return eliminated;
    }

    public void setEliminated(boolean eliminated) {
        this.eliminated = eliminated;
    }

    public int getKills() {
        return kills;
    }

    public void incrementKills() {
        this.kills++;
    }

    public int getShotsFired() {
        return shotsFired;
    }

    public void incrementShotsFired() {
        this.shotsFired++;
    }

    public int getShotsHit() {
        return shotsHit;
    }

    public void incrementShotsHit() {
        this.shotsHit++;
    }

    public List<Ship> getShips() {
        return ships;
    }

    public PlacementNotice getPlacementNotice() {
        return placementNotice;
    }

    public void setPlacementNotice(String message) {
        this.placementNotice = new PlacementNotice(nextPlacementNoticeId++, message);
    }

    public void clearPlacementNotice() {
        this.placementNotice = null;
    }

    public Optional<Ship> findShip(String shipId) {
        return ships.stream().filter(s -> s.getId().equals(shipId)).findFirst();
    }

    public int aliveShipsCount() {
        int count = 0;
        for (Ship ship : ships) {
            if (!ship.isSunk()) {
                count++;
            }
        }
        return count;
    }

    public int totalHp() {
        int hp = 0;
        for (Ship ship : ships) {
            hp += ship.intactSegments();
        }
        return hp;
    }

    public int maxHp() {
        int max = 0;
        for (Ship ship : ships) {
            max += ship.getType().length();
        }
        return max;
    }

    public void resetTurnFlags() {
        for (Ship ship : ships) {
            ship.setMovedThisTurn(false);
        }
    }

    public void resetForRematch() {
        this.ready = false;
        this.eliminated = false;
        this.kills = 0;
        this.shotsFired = 0;
        this.shotsHit = 0;
        this.ships.clear();
        this.placementNotice = null;
    }
}
