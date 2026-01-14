import type { PlayerSlot, Role } from "../types";

// Ruoli richiesti:
// - PK: solo pedoni
// - OTH: tutti i pezzi non-pedone + Re
export function roleAllowsPiece(role: Role, pieceType: string): boolean {
  const t = pieceType.toLowerCase(); // p n b r q k
  if (t === "k") return true;
  if (role === "PK") return t === "p";
  return t !== "p";
}

export function toggleRole(role: Role): Role {
  return role === "PK" ? "OTH" : "PK";
}

export function roleLabelIT(role: Role): string {
  return role === "PK" ? "Pedoni" : "Pezzi + Re";
}

export function slotRole(slot: PlayerSlot): Role {
  return slot.endsWith("PK") ? "PK" : "OTH";
}

export function slotSide(slot: PlayerSlot): "w" | "b" {
  return slot.startsWith("w") ? "w" : "b";
}

export function slotLabelIT(slot: PlayerSlot): string {
  const color = slot.startsWith("w") ? "Bianco" : "Nero";
  const role = slot.endsWith("PK") ? "Pedoni" : "Pezzi + Re";
  return `${color} — ${role}`;
}
