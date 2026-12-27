export type GamePhase = 'LOBBY' | 'PLACEMENT' | 'IN_PROGRESS' | 'FINISHED';
export type Orientation = 'HORIZONTAL' | 'VERTICAL';
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type ShotOutcome = 'MISS' | 'HIT' | 'ALREADY_HIT' | 'SUNK';
export type ShipType = 'CARRIER' | 'CRUISER' | 'SCOUT';

export interface ShipDto {
  id: string;
  ownerId: string;
  type: ShipType;
  name: string;
  length: number;
  x: number;
  y: number;
  orientation: Orientation;
  damaged: boolean[];
  sunk: boolean;
  movedThisTurn: boolean;
}

export interface PlayerPublicDto {
  id: string;
  name: string;
  color: string;
  host: boolean;
  ready: boolean;
  eliminated: boolean;
  aliveShips: number;
  totalShips: number;
  totalHp: number;
  maxHp: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
}

export interface CellMarkerDto {
  x: number;
  y: number;
  round: number;
  outcome: ShotOutcome;
  shooterName: string;
  targetName: string | null;
}

export interface CombatLogDto {
  id: number;
  round: number;
  type: string;
  message: string;
}

export interface ZoneDto {
  enabled: boolean;
  stormInset: number;
  shrinksAfterRound: boolean;
  safeMin: number;
  safeMax: number;
}

export interface PlacementNoticeDto {
  id: number;
  message: string;
}

export interface GameStateResponse {
  roomCode: string;
  phase: GamePhase;
  gridSize: number;
  maxPlayers: number;
  roundNumber: number;
  hostId: string;
  currentTurnPlayerId: string | null;
  currentTurnPlayerName: string | null;
  hasShotThisTurn: boolean;
  winnerId: string | null;
  winnerName: string | null;
  zone: ZoneDto;
  players: PlayerPublicDto[];
  myShips: ShipDto[];
  revealedShips: ShipDto[];
  markers: CellMarkerDto[];
  combatLog: CombatLogDto[];
  timerRemainingMs: number | null;
  timerDurationSeconds: number | null;
  placementNotice: PlacementNoticeDto | null;
}

export interface JoinGameResponse {
  roomCode: string;
  playerId: string;
  state: GameStateResponse;
}

export interface GameSummaryDto {
  roomCode: string;
  hostName: string;
  phase: GamePhase;
  playerCount: number;
  maxPlayers: number;
  gridSize: number;
  stormEnabled: boolean;
}

export interface ShootResponse {
  outcome: ShotOutcome;
  x: number;
  y: number;
  targetPlayerName: string | null;
  sunkShipName: string | null;
  eliminatedPlayerName: string | null;
  message: string;
  state: GameStateResponse;
}
