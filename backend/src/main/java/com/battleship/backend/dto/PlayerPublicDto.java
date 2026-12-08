package com.battleship.backend.dto;

public record PlayerPublicDto(
        String id,
        String name,
        String color,
        boolean host,
        boolean ready,
        boolean eliminated,
        int aliveShips,
        int totalShips,
        int totalHp,
        int maxHp,
        int kills,
        int shotsFired,
        int shotsHit
) {
}
