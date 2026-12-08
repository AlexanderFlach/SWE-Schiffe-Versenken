package com.battleship.backend.dto;

import jakarta.validation.constraints.Min;

public record ShootRequest(
        @Min(value = 0, message = "Ungültige X-Koordinate")
        int x,

        @Min(value = 0, message = "Ungültige Y-Koordinate")
        int y
) {
}
