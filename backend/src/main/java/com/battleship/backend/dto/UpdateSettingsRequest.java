package com.battleship.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateSettingsRequest(
        @NotNull(message = "Grid-Größe erforderlich")
        @Min(value = 10, message = "Grid muss mindestens 10x10 groß sein")
        @Max(value = 16, message = "Grid darf maximal 16x16 groß sein")
        Integer gridSize,

        @NotNull(message = "Maximale Spielerzahl erforderlich")
        @Min(value = 2, message = "Mindestens 2 Spieler erforderlich")
        @Max(value = 6, message = "Maximal 6 Spieler erlaubt")
        Integer maxPlayers,

        @NotNull(message = "Sturm-Option erforderlich")
        Boolean stormEnabled
) {
}
