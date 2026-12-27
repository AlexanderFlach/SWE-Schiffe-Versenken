package com.battleship.backend.domain;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class GameSession {
    public static final int MIN_PLAYERS = 2;
    public static final int DEFAULT_MAX_PLAYERS = 6;
    public static final int DEFAULT_GRID_SIZE = 12;
    public static final int PLACEMENT_DURATION_SECONDS = 60;
    public static final int TURN_DURATION_SECONDS = 30;
    private static final int MAX_LOG_ENTRIES = 50;

    private final String roomCode;
    private final String hostId;
    private int gridSize = DEFAULT_GRID_SIZE;
    private int maxPlayers = DEFAULT_MAX_PLAYERS;
    private boolean stormEnabled = true;

    private GamePhase phase = GamePhase.LOBBY;
    private final List<Player> players = new ArrayList<>();
    private int currentTurnIndex = 0;
    private int roundNumber = 1;
    private int stormInset = 0;
    private boolean hasShotThisTurn = false;
    private Instant timerDeadline;
    private Integer timerDurationSeconds;
    private String winnerId;

    private final Map<Coord, CellMarker> cellMarkers = new LinkedHashMap<>();
    private final List<CombatLogEntry> combatLog = new ArrayList<>();
    private long nextLogId = 1;
    private Instant lastUpdatedAt = Instant.now();

    public GameSession(String roomCode, String hostId) {
        this.roomCode = roomCode;
        this.hostId = hostId;
    }

    public void addLog(String type, String message) {
        combatLog.add(new CombatLogEntry(nextLogId++, roundNumber, type, message));
        if (combatLog.size() > MAX_LOG_ENTRIES) {
            combatLog.remove(0);
        }
        touch();
    }

    public void touch() {
        this.lastUpdatedAt = Instant.now();
    }

    public Optional<Player> findPlayer(String playerId) {
        return players.stream().filter(p -> p.getId().equals(playerId)).findFirst();
    }

    public Player getCurrentPlayer() {
        if (players.isEmpty() || currentTurnIndex < 0 || currentTurnIndex >= players.size()) {
            return null;
        }
        return players.get(currentTurnIndex);
    }

    public boolean canStormShrinkFurther() {
        return stormEnabled && (gridSize - 2 * (stormInset + 1) >= 4);
    }

    public boolean willStormShrinkAfterThisRound() {
        return phase == GamePhase.IN_PROGRESS
                && canStormShrinkFurther()
                && roundNumber >= 3
                && (roundNumber % 2 == 1);
    }

    public int distanceOutsideSafeZone(int x, int y, int inset) {
        int safeMin = inset;
        int safeMax = gridSize - 1 - inset;
        int dx = Math.max(0, Math.max(safeMin - x, x - safeMax));
        int dy = Math.max(0, Math.max(safeMin - y, y - safeMax));
        return dx + dy;
    }

    public boolean isOutsideSafeZone(int x, int y, int inset) {
        return distanceOutsideSafeZone(x, y, inset) > 0;
    }

    public String getRoomCode() {
        return roomCode;
    }

    public String getHostId() {
        return hostId;
    }

    public int getGridSize() {
        return gridSize;
    }

    public void setGridSize(int gridSize) {
        this.gridSize = gridSize;
    }

    public int getMaxPlayers() {
        return maxPlayers;
    }

    public void setMaxPlayers(int maxPlayers) {
        this.maxPlayers = maxPlayers;
    }

    public boolean isStormEnabled() {
        return stormEnabled;
    }

    public void setStormEnabled(boolean stormEnabled) {
        this.stormEnabled = stormEnabled;
    }

    public GamePhase getPhase() {
        return phase;
    }

    public void setPhase(GamePhase phase) {
        this.phase = phase;
    }

    public List<Player> getPlayers() {
        return players;
    }

    public int getCurrentTurnIndex() {
        return currentTurnIndex;
    }

    public void setCurrentTurnIndex(int currentTurnIndex) {
        this.currentTurnIndex = currentTurnIndex;
    }

    public int getRoundNumber() {
        return roundNumber;
    }

    public void setRoundNumber(int roundNumber) {
        this.roundNumber = roundNumber;
    }

    public int getStormInset() {
        return stormInset;
    }

    public void setStormInset(int stormInset) {
        this.stormInset = stormInset;
    }

    public boolean isHasShotThisTurn() {
        return hasShotThisTurn;
    }

    public void setHasShotThisTurn(boolean hasShotThisTurn) {
        this.hasShotThisTurn = hasShotThisTurn;
    }

    public Instant getTimerDeadline() {
        return timerDeadline;
    }

    public void setTimerDeadline(Instant timerDeadline) {
        this.timerDeadline = timerDeadline;
    }

    public Integer getTimerDurationSeconds() {
        return timerDurationSeconds;
    }

    public void setTimerDurationSeconds(Integer timerDurationSeconds) {
        this.timerDurationSeconds = timerDurationSeconds;
    }

    public void clearTimer() {
        this.timerDeadline = null;
        this.timerDurationSeconds = null;
    }

    public String getWinnerId() {
        return winnerId;
    }

    public void setWinnerId(String winnerId) {
        this.winnerId = winnerId;
    }

    public Map<Coord, CellMarker> getCellMarkers() {
        return cellMarkers;
    }

    public List<CombatLogEntry> getCombatLog() {
        return combatLog;
    }

    public Instant getLastUpdatedAt() {
        return lastUpdatedAt;
    }

    public void resetForRematch() {
        this.phase = GamePhase.LOBBY;
        this.currentTurnIndex = 0;
        this.roundNumber = 1;
        this.stormInset = 0;
        this.hasShotThisTurn = false;
        clearTimer();
        this.winnerId = null;
        this.cellMarkers.clear();
        this.combatLog.clear();
        for (Player player : players) {
            player.resetForRematch();
        }
        touch();
    }
}
