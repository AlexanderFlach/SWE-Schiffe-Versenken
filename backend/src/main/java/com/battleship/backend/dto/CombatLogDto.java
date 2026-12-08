package com.battleship.backend.dto;

public record CombatLogDto(
        long id,
        int round,
        String type,
        String message
) {
}
