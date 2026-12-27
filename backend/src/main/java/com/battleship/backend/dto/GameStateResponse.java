package com.battleship.backend.dto;

import com.battleship.backend.domain.GamePhase;
import java.util.List;

public record GameStateResponse(
        String roomCode,
        GamePhase phase,
        int gridSize,
        int maxPlayers,
        int roundNumber,
        String hostId,
        String currentTurnPlayerId,
        String currentTurnPlayerName,
        boolean hasShotThisTurn,
        String winnerId,
        String winnerName,
        ZoneDto zone,
        List<PlayerPublicDto> players,
        List<ShipDto> myShips,
        List<ShipDto> revealedShips,
        List<CellMarkerDto> markers,
        List<CombatLogDto> combatLog,
        Long timerRemainingMs,
        Integer timerDurationSeconds,
        PlacementNoticeDto placementNotice
) {
}
