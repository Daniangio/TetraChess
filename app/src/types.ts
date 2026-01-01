export type Role = "PK" | "OTH"; // PK = Pedoni, OTH = Pezzi + Re

export type Players = {
  wPK?: string;  // Bianco: Pedoni
  wOTH?: string; // Bianco: Pezzi + Re
  bPK?: string;  // Nero: Pedoni
  bOTH?: string; // Nero: Pezzi + Re
};

export type PlayerNames = Record<string, string>;

export type LastMove = {
  uci: string;
  san: string;
  byUid: string;
  at: number; // ms epoch
};

export type GameDoc = {
  createdAt?: any; // serverTimestamp
  status: "lobby" | "active" | "finished";
  fen: string;

  // Alternanza: ogni lato alterna tra ruolo Pedoni e ruolo Pezzi+Re
  nextRoleW: Role;
  nextRoleB: Role;

  players: Players;
  playerNames?: PlayerNames;

  lastMove?: LastMove;
  moveCount?: number;
};
