package com.battleship.backend.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.function.ToIntFunction;

public class Ship {
    private final String id;
    private final String ownerId;
    private final ShipType type;
    private int x;
    private int y;
    private Orientation orientation;
    private final boolean[] damaged;
    private boolean movedThisTurn;

    public Ship(String id, String ownerId, ShipType type, int x, int y, Orientation orientation) {
        this.id = id;
        this.ownerId = ownerId;
        this.type = type;
        this.x = x;
        this.y = y;
        this.orientation = orientation;
        this.damaged = new boolean[type.length()];
        this.movedThisTurn = false;
    }

    public static List<Coord> computeCells(int x, int y, Orientation orientation, int length) {
        List<Coord> coords = new ArrayList<>(length);
        for (int i = 0; i < length; i++) {
            int cx = orientation == Orientation.HORIZONTAL ? x + i : x;
            int cy = orientation == Orientation.VERTICAL ? y + i : y;
            coords.add(new Coord(cx, cy));
        }
        return coords;
    }

    public List<Coord> cells() {
        return computeCells(x, y, orientation, type.length());
    }

    public int segmentIndexAt(int cx, int cy) {
        List<Coord> current = cells();
        for (int i = 0; i < current.size(); i++) {
            Coord c = current.get(i);
            if (c.x() == cx && c.y() == cy) {
                return i;
            }
        }
        return -1;
    }

    public boolean occupies(int cx, int cy) {
        return segmentIndexAt(cx, cy) != -1;
    }

    public boolean hitSegment(int index) {
        if (index < 0 || index >= damaged.length) {
            return false;
        }
        if (damaged[index]) {
            return false;
        }
        damaged[index] = true;
        return true;
    }

    /**
     * Damages the intact segment furthest outside the safe zone (strictly positive distance).
     * Returns false if no intact segment lies outside the safe zone.
     */
    public boolean damageFurthestOutsideSegment(ToIntFunction<Coord> outsideDistance) {
        List<Coord> current = cells();
        int targetIndex = -1;
        int maxDistance = 0;
        for (int i = 0; i < current.size(); i++) {
            if (damaged[i]) {
                continue;
            }
            int distance = outsideDistance.applyAsInt(current.get(i));
            if (distance > maxDistance) {
                maxDistance = distance;
                targetIndex = i;
            }
        }
        if (targetIndex == -1) {
            return false;
        }
        damaged[targetIndex] = true;
        return true;
    }

    public boolean isSunk() {
        for (boolean d : damaged) {
            if (!d) {
                return false;
            }
        }
        return true;
    }

    public int intactSegments() {
        int count = 0;
        for (boolean d : damaged) {
            if (!d) {
                count++;
            }
        }
        return count;
    }

    public List<Boolean> damagedFlags() {
        List<Boolean> flags = new ArrayList<>(damaged.length);
        for (boolean d : damaged) {
            flags.add(d);
        }
        return flags;
    }

    public String getId() {
        return id;
    }

    public String getOwnerId() {
        return ownerId;
    }

    public ShipType getType() {
        return type;
    }

    public int getX() {
        return x;
    }

    public int getY() {
        return y;
    }

    public Orientation getOrientation() {
        return orientation;
    }

    public boolean isMovedThisTurn() {
        return movedThisTurn;
    }

    public void setPosition(int x, int y, Orientation orientation) {
        this.x = x;
        this.y = y;
        this.orientation = orientation;
    }

    public void setMovedThisTurn(boolean movedThisTurn) {
        this.movedThisTurn = movedThisTurn;
    }
}
