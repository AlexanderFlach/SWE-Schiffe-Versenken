package com.battleship.backend.domain;

public enum ShipType {
    CARRIER("Flugzeugträger", 5),
    CRUISER("Kreuzer", 3),
    SCOUT("Aufklärungsboot", 2);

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
