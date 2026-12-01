package com.battleship.backend.dto;

import com.battleship.backend.domain.ShotOutcome;

public record ShootResponse(
        ShotOutcome outcome,
        int x,
        int y,
        String targetPlayerName,
        String sunkShipName,
        String eliminatedPlayerName,
        String message,
        GameStateResponse state
) {
}
