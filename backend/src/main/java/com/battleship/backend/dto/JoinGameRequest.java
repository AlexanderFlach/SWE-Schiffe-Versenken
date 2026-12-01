package com.battleship.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record JoinGameRequest(
        @NotBlank(message = "Spielername darf nicht leer sein")
        @Size(min = 1, max = 20, message = "Spielername muss 1 bis 20 Zeichen lang sein")
        String playerName
) {
}
