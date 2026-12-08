package com.battleship.backend.domain;

public enum ShipType {
    CRUISER("Kreuzer", 3),
    DESTROYER("Zerstörer", 2),
    SUBMARINE("U-Boot", 2);

    private final String displayName;
    private final int length;

    ShipType(String displayName, int length) {
        this.displayName = displayName;
        this.length = length;
    }

    public String displayName() {
        return displayName;
    }

    public int length() {
        return length;
    }
}
