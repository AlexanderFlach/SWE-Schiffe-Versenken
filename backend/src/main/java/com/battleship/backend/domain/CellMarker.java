package com.battleship.backend.domain;

public record CellMarker(
        int x,
        int y,
        int round,
        ShotOutcome outcome,
        String shooterName,
        String targetName
) {
}
