package com.battleship.backend.controller;

import com.battleship.backend.dto.CreateGameRequest;
import com.battleship.backend.dto.GameStateResponse;
import com.battleship.backend.dto.GameSummaryDto;
import com.battleship.backend.dto.JoinGameRequest;
import com.battleship.backend.dto.JoinGameResponse;
import com.battleship.backend.dto.MoveShipRequest;
import com.battleship.backend.dto.PlaceShipRequest;
import com.battleship.backend.dto.ReadyRequest;
import com.battleship.backend.dto.RotateShipRequest;
import com.battleship.backend.dto.ShootRequest;
import com.battleship.backend.dto.ShootResponse;
import com.battleship.backend.dto.UpdateSettingsRequest;
import com.battleship.backend.service.GameService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/games")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @GetMapping
    public List<GameSummaryDto> listGames() {
        return gameService.listGames();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JoinGameResponse createGame(@Valid @RequestBody CreateGameRequest request) {
        return gameService.createGame(request);
    }

    @PostMapping("/{roomCode}/join")
    public JoinGameResponse joinGame(
            @PathVariable String roomCode,
            @Valid @RequestBody JoinGameRequest request) {
        return gameService.joinGame(roomCode, request);
    }

    @GetMapping("/{roomCode}")
    public GameStateResponse getState(
            @PathVariable String roomCode,
            @RequestParam(required = false) String playerId) {
        return gameService.getState(roomCode, playerId);
    }

    @PatchMapping("/{roomCode}/settings")
    public GameStateResponse updateSettings(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @Valid @RequestBody UpdateSettingsRequest request) {
        return gameService.updateSettings(roomCode, playerId, request);
    }

    @PostMapping("/{roomCode}/start")
    public GameStateResponse startPlacement(
            @PathVariable String roomCode,
            @RequestParam String playerId) {
        return gameService.startPlacement(roomCode, playerId);
    }

    @PostMapping("/{roomCode}/placement/randomize")
    public GameStateResponse randomizePlacement(
            @PathVariable String roomCode,
            @RequestParam String playerId) {
        return gameService.randomizePlacement(roomCode, playerId);
    }

    @PostMapping("/{roomCode}/placement/ship")
    public GameStateResponse placeShip(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @Valid @RequestBody PlaceShipRequest request) {
        return gameService.placeShip(roomCode, playerId, request);
    }

    @PostMapping("/{roomCode}/placement/ready")
    public GameStateResponse setReady(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @RequestBody ReadyRequest request) {
        return gameService.setReady(roomCode, playerId, request.ready());
    }

    @PostMapping("/{roomCode}/move")
    public GameStateResponse moveShip(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @Valid @RequestBody MoveShipRequest request) {
        return gameService.moveShip(roomCode, playerId, request);
    }

    @PostMapping("/{roomCode}/rotate")
    public GameStateResponse rotateShip(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @Valid @RequestBody RotateShipRequest request) {
        return gameService.rotateShip(roomCode, playerId, request);
    }

    @PostMapping("/{roomCode}/shoot")
    public ShootResponse shoot(
            @PathVariable String roomCode,
            @RequestParam String playerId,
            @Valid @RequestBody ShootRequest request) {
        return gameService.shoot(roomCode, playerId, request);
    }

    @PostMapping("/{roomCode}/end-turn")
    public GameStateResponse endTurn(
            @PathVariable String roomCode,
            @RequestParam String playerId) {
        return gameService.endTurn(roomCode, playerId);
    }

    @PostMapping("/{roomCode}/rematch")
    public GameStateResponse rematch(
            @PathVariable String roomCode,
            @RequestParam String playerId) {
        return gameService.rematch(roomCode, playerId);
    }
}
