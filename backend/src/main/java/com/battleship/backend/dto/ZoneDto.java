package com.battleship.backend.dto;

public record ZoneDto(
        boolean enabled,
        int stormInset,
        boolean shrinksAfterRound,
        int safeMin,
        int safeMax
) {
}
