package com.battleship.backend.dto;

import com.battleship.backend.domain.Orientation;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PlaceShipRequest(
        @NotBlank(message = "Schiff-ID erforderlich")
        String shipId,

        @Min(value = 0, message = "Ungültige X-Koordinate")
        int x,

        @Min(value = 0, message = "Ungültige Y-Koordinate")
        int y,

        @NotNull(message = "Ausrichtung erforderlich")
        Orientation orientation
) {
}
