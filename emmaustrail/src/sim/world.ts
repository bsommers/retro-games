// The live world the simulation modules work on, with the lookups they share.
import type {
  AilmentDef, BossDef, BossId, Content, EraDef, EventDef, HotelDef, Line, OrderDef, RouteDef, SfxId, Tone, Waypoint,
} from '../core/types.ts';
import type { Rng } from '../core/rng.ts';
import { fmt } from './text.ts';
import type { Vars } from './text.ts';
import { hasTrait, living } from './state.ts';
import type { GameState, Meta, Phase, Pilgrim } from './state.ts';
import { TUNE } from './tuning.ts';

export interface World {
  content: Content;
  events: Map<string, EventDef>;
  meta: Meta;
  g: GameState;
  rng: Rng;
  /** Death notices waiting to be queued by the flow. */
  deaths: Phase[];
  /** Sounds collected during the current action. */
  cue: SfxId[];
}

/** Who {name} and {other} are, as pilgrim ids. */
export interface Who { subject: number; other: number }

export function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`missing ${what}`);
  return value;
}

export function indexEvents(content: Content): Map<string, EventDef> {
  const map = new Map<string, EventDef>();
  for (const e of content.events) map.set(e.id, e);
  for (const r of content.routes) for (const w of r.waypoints) if (w.encounter) map.set(w.encounter.id, w.encounter);
  return map;
}

export const eraOf = (w: World): EraDef => must(w.content.eras.find((e) => e.id === w.g.era), `era ${w.g.era}`);
export const routeOf = (w: World): RouteDef => must(w.content.routes.find((r) => r.id === w.g.route), `route ${w.g.route}`);
export const orderOf = (w: World): OrderDef => must(w.content.orders.find((o) => o.id === w.g.order), `order ${w.g.order}`);
export const bossOf = (w: World, id: BossId): BossDef => must(w.content.bosses.find((b) => b.id === id), `boss ${id}`);
export const hotelOf = (w: World, id: string): HotelDef => must(w.content.hotels.find((h) => h.id === id), `hotel ${id}`);
export const ailmentOf = (w: World, id: string): AilmentDef =>
  must(w.content.ailments.find((a) => a.id === id), `ailment ${id}`);
export const eventOf = (w: World, id: string): EventDef => must(w.events.get(id), `event ${id}`);

export function waypoint(w: World, i: number): Waypoint {
  const list = routeOf(w).waypoints;
  return must(list[Math.max(0, Math.min(list.length - 1, i))], `waypoint ${i}`);
}

/** Where the party stands, or the waypoint it is walking towards. */
export function here(w: World): Waypoint {
  return waypoint(w, w.g.at >= 0 ? w.g.at : w.g.next);
}

export function totalMiles(w: World): number {
  return waypoint(w, Infinity).mile;
}

export function progress(w: World): number {
  return Math.max(0, Math.min(1, w.g.mile / totalMiles(w)));
}

export function nearest(w: World): Waypoint {
  if (w.g.at >= 0) return waypoint(w, w.g.at);
  return routeOf(w).waypoints.reduce((a, b) => (Math.abs(b.mile - w.g.mile) < Math.abs(a.mile - w.g.mile) ? b : a));
}

/** The day PI Planning begins: a slow era is given proportionally longer to walk the same road. */
export function deadlineFor(route: RouteDef, era: EraDef): number {
  return Math.round(route.deadlineDay / era.mods.speed) + TUNE.deadlineSlack;
}

export const deadline = (w: World): number => deadlineFor(routeOf(w), eraOf(w));

export function leader(g: GameState): Pilgrim | undefined {
  return living(g)[0];
}

export function pilgrim(g: GameState, id: number): Pilgrim | undefined {
  return g.party.find((p) => p.id === id);
}

export function vars(w: World, who?: Who): Vars {
  const lead = (leader(w.g) ?? w.g.party[0])?.name ?? 'The party';
  const name = (who && pilgrim(w.g, who.subject)?.name) ?? lead;
  return {
    name,
    other: (who && pilgrim(w.g, who.other)?.name) ?? name,
    leader: lead,
    n: living(w.g).length,
    place: nearest(w).name,
  };
}

export function say(w: World, text: string, who?: Who): string {
  return fmt(eraOf(w), text, vars(w, who));
}

export function line(w: World, text: string, tone?: Tone, who?: Who): Line {
  const out = say(w, text, who);
  return tone ? { text: out, tone } : { text: out };
}

/** Pick a living pilgrim and a different one. */
export function pickWho(w: World): Who {
  const crew = w.rng.shuffle(living(w.g));
  const a = crew[0]?.id ?? 0;
  return { subject: a, other: crew[1]?.id ?? a };
}

/** The party's credit burn for one travelling day. */
export function dailyBurn(w: World): number {
  const saved = hasTrait(w.g, 'summarizer') ? TUNE.summarizer : 1;
  return Math.max(0, Math.round(living(w.g).length * TUNE.effort[w.g.effort].burn * eraOf(w).mods.burn * saved));
}

/** The local price of something, never below 1. */
export function price(w: World, base: number, at: Waypoint = here(w)): number {
  return Math.max(1, Math.round(base * (at.priceMult ?? 1) * eraOf(w).mods.price));
}
