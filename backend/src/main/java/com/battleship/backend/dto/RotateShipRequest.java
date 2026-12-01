package com.battleship.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record RotateShipRequest(
        @NotBlank(message = "Schiff-ID erforderlich")
        String shipId
) {
}
