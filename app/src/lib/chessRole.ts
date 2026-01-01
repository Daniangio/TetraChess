import type { Role } from "../types";

// Ruoli richiesti:
// - PK: solo pedoni
// - OTH: tutti i pezzi non-pedone + Re
export function roleAllowsPiece(role: Role, pieceType: string): boolean {
  const t = pieceType.toLowerCase(); // p n b r q k
  if (role === "PK") return t === "p";
  return t !== "p";
}

export function toggleRole(role: Role): Role {
  return role === "PK" ? "OTH" : "PK";
}

export function roleLabelIT(role: Role): string {
  return role === "PK" ? "Pedoni" : "Pezzi + Re";
}
