package com.battleship.backend.dto;

import com.battleship.backend.domain.Orientation;
import com.battleship.backend.domain.ShipType;
import java.util.List;

public record ShipDto(
        String id,
        String ownerId,
        ShipType type,
        String name,
        int length,
        int x,
        int y,
        Orientation orientation,
        List<Boolean> damaged,
        boolean sunk,
        boolean movedThisTurn
) {
}
