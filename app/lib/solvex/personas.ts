import type { Address } from "@solana/kit";

export type Persona = {
  id: string;
  name: string;
  role: string;
  address: Address;
};

// Fixed demo identities for mock mode (DOC07 demo script). Mock mode has no
// wallet signatures, so the UI lets you act as any of them.
export const PERSONAS = {
  lucia: {
    id: "lucia",
    name: "Lucía",
    role: "Designer, group member, payee",
    address: "4MH4AqiEr8HcXJ4HsLwQz9eHpPi18PuUML5tqCJwbphD" as Address,
  },
  martin: {
    id: "martin",
    name: "Martín",
    role: "Group member",
    address: "7oWwHietp2U5Jzh5LzpkV3UXQj8A19AA5mitRmzeACzj" as Address,
  },
  sofia: {
    id: "sofia",
    name: "Sofía",
    role: "Group member",
    address: "FmtZPu1N5etN2mbz9b4sBghkUaj6j9tNFAcdcWEJFSCd" as Address,
  },
  propietario: {
    id: "propietario",
    name: "Landlord",
    role: "Rent recipient",
    address: "5GjzPrjF73MpFa2V3zF9o1XvuDw4JG1MLK4KAhpAXfAa" as Address,
  },
  clienta: {
    id: "clienta",
    name: "Client (Spain)",
    role: "Payer",
    address: "97aBTRC1z13EBFnJr7fQ65xEEwvqhw1Wz7Gge4w2deDY" as Address,
  },
  agente: {
    id: "agente",
    name: "Solvex agent",
    role: "Registers routes",
    address: "8VYa1f9ox7QRUNxuu66L3QDBgStTHMFbuLK6kmZGmzhn" as Address,
  },
  atacante: {
    id: "atacante",
    name: "Unknown wallet",
    role: "Divert target",
    address: "AT4ZVxRUtWbERy3G5fJmZbS3J3UoJbKBv9tcs2CrKU9Q" as Address,
  },
} satisfies Record<string, Persona>;

export type PersonaId = keyof typeof PERSONAS;

export const PERSONA_LIST: Persona[] = Object.values(PERSONAS);

export function personaName(address: Address): string | null {
  return PERSONA_LIST.find((p) => p.address === address)?.name ?? null;
}
