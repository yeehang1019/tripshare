import type {Event as TripEvent,Expense,Permission} from '@/lib/ledger';
import type {personalView} from '@/lib/personal';

export type RecordT = {
  directoryOnly?:boolean;
  memberKeys?: Record<string,string>;
  id: string;
  data: TripEvent;
  planning?:TripEvent;
  entryContext?:TripEvent;
  ownEntries?:Expense[];
  owner: boolean;
  permissions: Permission[];
  person: string;
  revision: number;
  personal?:ReturnType<typeof personalView>;
};
export type InstallPrompt = globalThis.Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
export type PaletteName = "cyberpunk" | "cozy" | "plum" | "abyss" | "sahara" | "northern" | "kodak" | "amazon" | "interstellar" | "kyoto";
export type ThemeMode = "system" | "light" | "night";
export type MotionMode = "full" | "smooth" | "battery";
export const paletteLabels: Record<PaletteName, string> = {
  cyberpunk: "Cyberpunk", cozy: "Cozy Cabin", plum: "Mount Hua Plum",
  abyss: "Abyss", sahara: "Sahara Dusk", northern: "Northern Lights",
  kodak: "Kodak Moment", amazon: "Amazon", interstellar: "Interstellar",
  kyoto: "Kyoto Spring",
};
export const previousPalette: Record<string, PaletteName> = {
  neon: "cyberpunk", sky: "abyss", mono: "interstellar",
  warm: "cozy", emerald: "amazon", crimson: "kyoto",
};
export const resolvePalette = (value: string | null): PaletteName | null =>
  value && Object.prototype.hasOwnProperty.call(paletteLabels, value) ? value as PaletteName :
    value && previousPalette[value] ? previousPalette[value] : null;
export const newEvent = (): TripEvent => ({
  schema: 2,
  name: "",
  kind: "trip",
  start: "",
  end: "",
  currency: "MYR",
  settlement: "MYR",
  rates: { MYR: 1 },
  people: [],
  expenses: [],
  payments: [],
  groups: [],
  activities: [],
  audit: [],
  budget: 0,
});
