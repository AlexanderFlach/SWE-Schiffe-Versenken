package com.battleship.backend.dto;

public record JoinGameResponse(
        String roomCode,
        String playerId,
        GameStateResponse state
) {
}
