package com.battleship.backend.domain;

public record CombatLogEntry(
        long id,
        int round,
        String type,
        String message
) {
}
