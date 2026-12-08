package com.battleship.backend.dto;

import com.battleship.backend.domain.ShotOutcome;

public record CellMarkerDto(
        int x,
        int y,
        int round,
        ShotOutcome outcome,
        String shooterName,
        String targetName
) {
}
