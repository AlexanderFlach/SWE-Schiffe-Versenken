export type GamePhase = 'LOBBY' | 'PLACEMENT' | 'IN_PROGRESS' | 'PLAYER_TURN' | 'ROUND_END_EVENTS' | 'FINISHED';
export type Orientation = 'HORIZONTAL' | 'VERTICAL';
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type ShotOutcome = 'MISS' | 'HIT' | 'ALREADY_HIT' | 'SUNK' | 'BLOCKED';
export type ShipType = 'CARRIER' | 'CRUISER' | 'SCOUT' | 'DESTROYER' | 'SUBMARINE';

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
  status?: 'ALIVE' | 'ELIMINATED' | 'DISCONNECTED';
  rank?: number;
  bot?: boolean;
  aliveShips: number;
  totalShips: number;
  totalHp?: number;
  maxHp?: number;
  kills?: number;
  shotsFired?: number;
  shotsHit?: number;
}

export interface CellMarkerDto {
  // Mock metadata distinguishes repeat selections and groups all cells of a salvo.
  shotId?: number;
  balloonPopped?: boolean;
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
  bounds?: Bounds;
  nextBounds?: Bounds;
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
  // Absent on the original Spring Boot server.
  deadline?: number;
  turn?: TurnDto;
  equipment?: EquipmentDto;
  notice?: string;
  bounce?: { id: number; shipId: string; direction: Direction };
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

export type TurnStep = 'MOVEMENT' | 'ABILITY_OR_ITEM' | 'SHOOTING';
export type ItemType = 'SONAR_PING' | 'SALVO' | 'SHIELD';
export type ShipAbility = 'EXTRA_SHOT' | 'FULL_REPAIR' | 'EXTENDED_MOVE';
export interface Point { x: number; y: number }
export interface Bounds { left: number; top: number; right: number; bottom: number }

export interface TurnDto {
  revision: number;
  step: TurnStep;
  shotsLeft: number;
  salvo: boolean;
}

export interface EquipmentDto {
  inventory: Record<ItemType, number>;
  abilities: ShipAbility[];
  contacts: Point[];
  scan: Point[];
  shields: { cells: Point[]; remaining: number }[];
}

export type TurnAction =
  | { kind: 'SKIP' }
  | { kind: 'MOVE'; shipId: string; direction: Direction }
  | { kind: 'ITEM'; item: 'SONAR_PING' | 'SHIELD'; target: Point; orientation: Orientation }
  | { kind: 'ITEM'; item: 'SALVO' }
  | { kind: 'ABILITY'; ability: 'FULL_REPAIR'; shipId: string }
  | { kind: 'ABILITY'; ability: 'EXTENDED_MOVE'; direction: Direction }
  | { kind: 'ABILITY'; ability: 'EXTRA_SHOT' }
  | { kind: 'SHOOT'; target: Point };
