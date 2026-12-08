package com.battleship.backend.dto;

import com.battleship.backend.domain.Direction;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record MoveShipRequest(
        @NotBlank(message = "Schiff-ID erforderlich")
        String shipId,

        @NotNull(message = "Richtung erforderlich")
        Direction direction
) {
}
