package com.battleship.backend.dto;

import com.battleship.backend.domain.GamePhase;

public record GameSummaryDto(
        String roomCode,
        String hostName,
        GamePhase phase,
        int playerCount,
        int maxPlayers,
        int gridSize,
        boolean stormEnabled
) {
}
