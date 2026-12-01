package com.battleship.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateGameRequest(
        @NotBlank(message = "Spielername darf nicht leer sein")
        @Size(min = 1, max = 20, message = "Spielername muss 1 bis 20 Zeichen lang sein")
        String playerName,

        @Min(value = 10, message = "Grid muss mindestens 10x10 groß sein")
        @Max(value = 16, message = "Grid darf maximal 16x16 groß sein")
        Integer gridSize,

        @Min(value = 2, message = "Mindestens 2 Spieler erforderlich")
        @Max(value = 6, message = "Maximal 6 Spieler erlaubt")
        Integer maxPlayers,

        Boolean stormEnabled
) {
}
