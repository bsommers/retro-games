// The Emmaus Trail: shared contract. Every module codes against this file and nothing else from other modules.
// Rules: types only (no runtime code), no enums, no namespaces. Import with `import type { ... } from '../core/types.ts'`.

// ---------------------------------------------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------------------------------------------

/** Era = the skin and rule modifiers. Chosen at the start of a run. */
export type EraId = 'classic' | 'victorian' | 'modern' | 'ancient';
/** Route = the terrain and the destination. `south` is sealed until one pilgrimage has been completed. */
export type RouteId = 'snow' | 'beach' | 'mountain' | 'south';
export type Terrain = 'plains' | 'forest' | 'city' | 'desert' | 'beach' | 'sea' | 'mountain' | 'snow' | 'ice' | 'swamp';
export type Weather = 'clear' | 'rain' | 'fog' | 'heat' | 'snow' | 'storm' | 'aurora';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';
export type Pace = 'amble' | 'march' | 'crunch';
/** Reasoning effort = how many token credits each pilgrim burns per day. */
export type Effort = 'terse' | 'standard' | 'extended';
/** Who funds the pilgrimage: sets starting supplies and the score multiplier. */
export type OrderId = 'unicorn' | 'enterprise' | 'collective';
export type TraitId = 'summarizer' | 'negotiator' | 'debugger' | 'navigator' | 'optimist' | 'skeptic' | 'chaplain' | 'hallucinator';
export type BossId =
  | 'frontdesk' | 'ratelimiter' | 'krampus' | 'yeti' | 'cableshark' | 'sphinx'
  | 'recruiter' | 'printer' | 'goose' | 'rte' | 'oldweights';
/** The six things a party can try in a confrontation. */
export type MoveType = 'logic' | 'charm' | 'bribe' | 'bluff' | 'policy' | 'tech';
export type MinigameId = 'captcha' | 'tokenrain';
/**
 * Supplies. Units matter:
 *  credits = token credits, in THOUSANDS of tokens (the party's food; wallet caps at 250)
 *  budget  = money in whole currency units (hotels, tolls, shop)
 *  points  = hotel loyalty points (10 points pay for 1 unit of budget at a hotel)
 *  patches = hotfix patches (medicine: one cures one ailment)
 *  spares  = spare parts for the cart
 */
export type ResKey = 'credits' | 'budget' | 'points' | 'patches' | 'spares';
export type LandmarkId =
  | 'town' | 'hotel' | 'store' | 'datacenter' | 'shrine' | 'bridge' | 'firewall' | 'tollbooth' | 'lighthouse' | 'igloo'
  | 'cabin' | 'cave' | 'dock' | 'island' | 'tower' | 'ruins' | 'conference' | 'monolith' | 'station' | 'memorial';
export type PropId =
  | 'tokens' | 'gpu' | 'patch' | 'keycard' | 'captcha' | 'postmortem' | 'backlog' | 'coffee' | 'error' | 'flame'
  | 'letter' | 'cable' | 'penguin' | 'goat' | 'drone' | 'vacuum' | 'bedbug' | 'minibar' | 'badge' | 'map';
export type SfxId =
  | 'select' | 'confirm' | 'deny' | 'step' | 'coin' | 'spend' | 'hurt' | 'sick' | 'cure' | 'death'
  | 'arrive' | 'book' | 'boss' | 'hit' | 'miss' | 'win' | 'lose' | 'type' | 'alert';
export type MusicId = 'title' | 'trail' | 'town' | 'boss' | 'dirge' | 'victory' | 'dark';

/**
 * Lexicon keys. Any player-facing string may contain `[key]` (lower case) or `[Key]` (first letter capitalised);
 * the engine swaps in the current era's word. Example: "The [hotel] has lost your [message]." All words are
 * singular nouns except `credits`, `points` and `money` (plural). Do not invent keys outside this list.
 */
export type LexKey =
  | 'hotel'      // classic "hotel", victorian "coaching inn", ancient "caravanserai"
  | 'credits'    // "token credits"
  | 'token'      // "token"
  | 'money'      // plural currency name: "dollars"
  | 'points'     // "loyalty points"
  | 'cart'       // the vehicle that carries the Sacred Backlog
  | 'datacenter' // "datacenter"
  | 'network'    // "Wi-Fi"
  | 'message'    // "email"
  | 'patch'      // "hotfix patch"
  | 'spare'      // "spare caster"
  | 'captcha'    // "CAPTCHA"
  | 'store'      // "company store"
  | 'mile'       // "mile"
  | 'manager'    // "front desk manager"
  | 'planning'   // "PI Planning"
  | 'backlog'    // "Sacred Backlog"
  | 'standby';   // sleeping rough: "standby mode in the car park"

// ---------------------------------------------------------------------------------------------------------------
// Text templating (engine side). Content strings may use:
//   {name}    the pilgrim this event is about (the engine picks one living pilgrim per event)
//   {other}   a different living pilgrim (falls back to {name} when only one is left)
//   {leader}  the first living pilgrim
//   {n}       the number of living pilgrims
//   {place}   the name of the nearest waypoint
//   [key]     a lexicon word, see LexKey
// Money amounts in text: write `$40`; the engine swaps `$` for the era's currency mark.
// ---------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------
// Effects: the only way content changes the game state
// ---------------------------------------------------------------------------------------------------------------

/** Which pilgrim(s) an effect hits. `subject` = the event's {name}; `other` = the event's {other}. */
export type Target = 'subject' | 'other' | 'all' | 'random' | 'weakest' | 'strongest' | 'leader';

export type Effect =
  /** Add `n` to a supply (negative removes). With `pct`, `n` is a percentage of the current amount (-50 = lose half). */
  | { k: 'res'; res: ResKey; n: number; pct?: boolean }
  /** Change coherence (health, 0..100). Reaching 0 kills. */
  | { k: 'health'; who: Target; n: number }
  /** Give an ailment (AilmentDef.id). */
  | { k: 'ail'; who: Target; ailment: string }
  /** Cure one ailment by id, or all of them when `ailment` is omitted. */
  | { k: 'cure'; who: Target; ailment?: string }
  /** Kill outright. `cause` completes the sentence "{name} has died of ...". Use rarely. */
  | { k: 'kill'; who: Target; cause: string }
  /** Party morale, 0..100. */
  | { k: 'morale'; n: number }
  /** Party fatigue, 0..100 (high is bad). */
  | { k: 'fatigue'; n: number }
  /** Lose `n` days (negative gains time back). The deadline does not move. */
  | { k: 'days'; n: number }
  /** Move along the trail by `n` miles (negative = pushed back). */
  | { k: 'miles'; n: number }
  /** Set a named flag (default value 1). Flags are free-form strings; namespace yours, e.g. "ev.goat-fed". */
  | { k: 'flag'; flag: string; v?: number }
  /** A stray joins the party if there is room (max 5). `misfit` draws from the Isle of Misfit Models pool. */
  | { k: 'recruit'; pool: 'stray' | 'misfit' }
  /** Start a confrontation with a boss once this outcome's text has been read. */
  | { k: 'boss'; boss: BossId }
  /** Start a minigame; the engine turns the score into a reward. `tokenrain` pays credits; `captcha` pays nothing by itself. */
  | { k: 'minigame'; game: MinigameId };

export interface Outcome {
  /** One to three sentences telling what happened. */
  text: string;
  effects?: Effect[];
  /** Relative chance among this choice's outcomes. Default 1. */
  weight?: number;
}

/** Conditions on the current state. All given fields must hold. */
export interface Requirement {
  /** A living pilgrim has this trait. */
  trait?: TraitId;
  /** A supply is at least this much. */
  min?: Partial<Record<ResKey, number>>;
  flag?: string;
  notFlag?: string;
  /** Morale at least this. */
  morale?: number;
}

export interface EventChoice {
  /** Unique within the event. */
  id: string;
  /** Button text, imperative, at most 40 characters. */
  label: string;
  /** Shown under the label, at most 60 characters. Optional. */
  hint?: string;
  /** The choice is shown disabled when unmet. */
  requires?: Requirement;
  /** Paid up front; the choice is disabled when the party cannot pay. Positive numbers. */
  cost?: Partial<Record<ResKey, number>>;
  /** One is picked by weight. At least one. */
  outcomes: Outcome[];
  /** When a living pilgrim has `trait`, add `weight` to the chance of `outcomes[outcome]`. */
  traitBonus?: { trait: TraitId; outcome: number; weight: number };
}

export interface EventDef {
  /** Unique, kebab-case. */
  id: string;
  title: string;
  /** Two to four sentences of set-up. */
  text: string;
  /** A prop to show in the scene. */
  art?: PropId;
  /** Relative chance among eligible events. Typical 10; rare 3; common 20. */
  weight: number;
  when?: {
    routes?: RouteId[];
    eras?: EraId[];
    terrains?: Terrain[];
    weather?: Weather[];
    minDay?: number;
    maxDay?: number;
    /** Only when credits are at or below this. */
    creditsBelow?: number;
    /** Only when morale is at or below this. */
    moraleBelow?: number;
    /** Only when at least this many pilgrims are alive. */
    minParty?: number;
    /** Only when at most this many pilgrims are alive (use 4 for events that offer a recruit). */
    maxParty?: number;
    flag?: string;
    notFlag?: string;
    /** Fire at most once per run. */
    once?: boolean;
  };
  /** One to four choices. A single choice is a plain "it happened" event; label it e.g. "Carry on". */
  choices: EventChoice[];
}

// ---------------------------------------------------------------------------------------------------------------
// Content definitions
// ---------------------------------------------------------------------------------------------------------------

export interface AilmentDef {
  /** Unique, kebab-case. `digital-dysentery` must exist. */
  id: string;
  name: string;
  /** One line shown on the status screen. */
  desc: string;
  /** Shown when caught. Uses {name}. */
  onset: string;
  /** Completes "{name} has died of ...". */
  deathCause: string;
  /** Shown when it clears. Uses {name}. */
  recovery: string;
  /** Coherence lost per day while ill: 2 (mild) .. 9 (savage). */
  dailyDamage: number;
  /** Days it lasts untreated: [min, max]. */
  duration: [number, number];
  /** Chance per day (0..0.3) of spreading to one other pilgrim. */
  contagion: number;
  /** Relative chance of being the ailment caught on an ordinary bad day. */
  weight: number;
  /** Multipliers on `weight` in these situations. Default 1 each. */
  risk?: {
    /** The wallet is empty: pilgrims are drinking from unsecured public endpoints. */
    noCredits?: number;
    /** Fatigue above 70. */
    exhausted?: number;
    cold?: number;
    heat?: number;
    wet?: number;
    /** Just slept in a one- or two-star place, or rough. */
    badLodging?: number;
    /** Pace is `crunch`. */
    crunch?: number;
  };
}

export interface TraitDef {
  id: TraitId;
  name: string;
  /** One line: what it does for the party, in plain words. */
  blurb: string;
}

export interface OrderDef {
  id: OrderId;
  name: string;
  blurb: string;
  /** Starting supplies. */
  start: Record<ResKey, number>;
  /** Final score multiplier: poorer orders score higher. */
  scoreMult: number;
}

export interface ShopItemDef {
  res: Exclude<ResKey, 'budget'>;
  /** May use lexicon keys. */
  name: string;
  blurb: string;
  /** How many units one purchase adds. */
  unit: number;
  /** Base price in budget for one purchase, before town and era multipliers. */
  price: number;
}

export interface HotelDef {
  /** Unique, kebab-case. */
  id: string;
  /** An invented name. Never a real chain. */
  name: string;
  stars: 1 | 2 | 3 | 4 | 5;
  /** One line of listing copy. */
  tagline: string;
  /** The catch, as a guest review would put it. */
  quirk: string;
  /** Per night for the whole party, before multipliers: 1 star about 20, 5 stars about 220. */
  rate: number;
  /** Limit to these eras / terrains. Omit for anywhere. */
  eras?: EraId[];
  terrains?: Terrain[];
  /** Something that may happen each night. */
  hazard?: { chance: number; outcome: Outcome };
  /** A boss that may dispute the reservation here. */
  boss?: BossId;
}

export interface Waypoint {
  /** Unique within the route, kebab-case. */
  id: string;
  name: string;
  /** Miles from the start. Strictly increasing along the route. The first waypoint is at mile 0. */
  mile: number;
  /**
   * town = lodging and usually a store; landmark = a sight, flavour only; obstacle = `encounter` fires on arrival;
   * boss = `boss` confronts the party; destination = the last waypoint.
   */
  kind: 'start' | 'town' | 'landmark' | 'obstacle' | 'boss' | 'destination';
  /** Terrain of the stretch that LEADS to this waypoint, and of the waypoint itself. */
  terrain: Terrain;
  landmark: LandmarkId;
  /** Two or three sentences shown on arrival. */
  blurb: string;
  /** Towns: how many lodging offers to show, 0..3. */
  hotels?: number;
  /** Has a store. */
  shop?: boolean;
  /**
   * A store that keeps short shelves: purchases of an item it will make per visit, in place of the usual number
   * (`TUNE.shopStock`). 0 = not sold here. Items left out keep the usual number.
   */
  stock?: Partial<Record<Exclude<ResKey, 'budget'>, number>>;
  /** Price multiplier here (stores and hotels). 1 = normal; remote places cost more. */
  priceMult?: number;
  /** obstacle: the event that fires on arrival. Its `weight` and `when` are ignored. */
  encounter?: EventDef;
  /** boss / destination: who stands in the way. */
  boss?: BossId;
  /** Lines the locals say when asked for news. Two to four. */
  chatter?: string[];
}

export interface RouteDef {
  id: RouteId;
  name: string;
  /** The sacred datacenter at the end. */
  destination: string;
  tagline: string;
  blurb: string;
  difficulty: 1 | 2 | 3 | 4;
  /** PI Planning begins on this day. Arriving later is a worse ending. */
  deadlineDay: number;
  /** Relative chance of each kind of weather. */
  weather: Partial<Record<Weather, number>>;
  /**
   * A road that is kind to an empty wallet. `harm` scales what starving costs here, both the daily damage and the
   * added risk of illness: 1 = the usual, 0 = none. `note` is shown with the empty-wallet warning, so the player
   * knows why. Left out, the road shows no mercy.
   */
  mercy?: { harm: number; note: string };
  waypoints: Waypoint[];
}

/** Colours for the DOM interface, as CSS colour strings. */
export interface UiTheme {
  bg: string; panel: string; ink: string; dim: string; accent: string; good: string; bad: string; border: string;
}

export interface EraDef {
  id: EraId;
  name: string;
  tagline: string;
  blurb: string;
  ui: UiTheme;
  /** Money is shown as `mark + amount` when `markAfter` is false, else `amount + mark`. */
  currency: { mark: string; markAfter: boolean };
  lexicon: Record<LexKey, string>;
  mods: {
    /** Multiplies every price. */
    price: number;
    /** Multiplies miles per day. */
    speed: number;
    /** Multiplies credit burn. */
    burn: number;
    /** Multiplies the chance of ailments. */
    risk: number;
    /** Multiplies the final score. */
    score: number;
  };
}

export interface BossMove {
  id: string;
  /** What the boss is visibly about to do. It must hint at `counter` without naming it. */
  telegraph: string;
  /** What happens when the party fails to counter. */
  attack: string;
  /** What happens when the party counters. */
  countered: string;
  /** The one move type that stops this. */
  counter: MoveType;
  /** Applied when the move lands. Keep to res / morale / fatigue / health / ail / days. */
  effects: Effect[];
}

export interface BossDef {
  id: BossId;
  name: string;
  /** e.g. "Keeper of the Reservation System". */
  title: string;
  /** Two to four lines shown as the confrontation opens. */
  intro: string[];
  /** How much persuading it takes: 6 (pushover) .. 14 (final boss). */
  resolve: number;
  /** Move types that work well (+1) and badly (-1) when they are not the counter. */
  weak: MoveType[];
  resist: MoveType[];
  /** Four to six. The engine picks one per round. */
  moves: BossMove[];
  /** What the party says or does for each move type. One or more lines each. */
  playerLines: Record<MoveType, string[]>;
  win: string;
  lose: string;
  flee: string;
  reward: Effect[];
  penalty: Effect[];
}

export interface EndingDef {
  /** See EndingKind. */
  kind: EndingKind;
  /** Limit to a route. A route-specific ending wins over a general one. */
  route?: RouteId;
  title: string;
  /** Paragraphs. */
  text: string[];
  mood: 'festive' | 'normal' | 'grim' | 'dark';
}

/**
 * triumph  = arrived on time with at least four pilgrims
 * arrived  = arrived on time with fewer
 * late     = arrived after PI Planning began
 * wipe     = everyone died
 * missed   = still on the trail when the whole increment ended
 * twist    = the South Pole ending
 */
export type EndingKind = 'triumph' | 'arrived' | 'late' | 'wipe' | 'missed' | 'twist';

export interface NamePool {
  /** Honorifics, e.g. "Brother", "Sister", "Deacon". At least 8. */
  titles: string[];
  /** Invented machine-learning-flavoured given names, e.g. "Softmax", "Backprop". At least 40. */
  names: string[];
  /** Names for strays that join mid-trail. At least 10. */
  strays: string[];
  /** Deprecated oddballs from the Isle of Misfit Models: a name and one line about what is wrong with them. At least 10. */
  misfits: { name: string; flaw: string }[];
}

export interface Flavor {
  /** Daily trail log lines for uneventful days. Use {name}/{other}/lexicon keys. At least 60. */
  travel: string[];
  /** Per-weather log lines. At least 5 each. */
  weather: Record<Weather, string[]>;
  /** Lines for a night spent rough. At least 10. */
  standby: string[];
  /** Suggested one-line epitaphs for the blameless postmortem. At least 20. */
  epitaphs: string[];
  /** Generic things townsfolk say. At least 20. */
  chatter: string[];
  /** Why a listing is sold out, e.g. "Booked solid by a blockchain retreat." At least 15. */
  soldOut: string[];
  /** Loading-screen-style tips. At least 15. */
  tips: string[];
  /** How-to-play paragraphs for the help screen. 6 to 10. */
  help: string[];
  /** Opening briefing paragraphs before the trail begins. 3 to 5. */
  briefing: string[];
  /** What the gig board offers when the party takes a day job in town. At least 10. */
  gigs: string[];
  /** Why a pilgrim walked out when morale hit zero, completing "{name} has left the party to ...". At least 10. */
  desertions: string[];
}

/** Everything the engine needs. Assembled in src/content/index.ts. */
export interface Content {
  eras: EraDef[];
  routes: RouteDef[];
  orders: OrderDef[];
  traits: TraitDef[];
  shop: ShopItemDef[];
  hotels: HotelDef[];
  names: NamePool;
  flavor: Flavor;
  events: EventDef[];
  ailments: AilmentDef[];
  bosses: BossDef[];
  endings: EndingDef[];
}

// ---------------------------------------------------------------------------------------------------------------
// Engine -> interface: the View. The interface is a thin renderer of whatever View the engine returns.
// ---------------------------------------------------------------------------------------------------------------

export type Tone = 'normal' | 'good' | 'bad' | 'dim' | 'boss' | 'system';

export interface Line { text: string; tone?: Tone }

export interface Choice {
  id: string;
  label: string;
  hint?: string;
  /** Right-aligned price or cost text, already formatted. */
  cost?: string;
  disabled?: boolean;
  tone?: 'primary' | 'danger' | 'quiet';
}

/** A richer list entry: a hotel offer, a shop item, a pilgrim. Clickable when `id` is set (same as a Choice id). */
export interface Card {
  id?: string;
  title: string;
  subtitle?: string;
  body?: string;
  /** 0..5; shown as stars when present. */
  stars?: number;
  /** A short tag, e.g. "LAST ROOM", "SOLD OUT", "ILL". */
  badge?: string;
  badgeTone?: Tone;
  stats?: { label: string; value: string; tone?: Tone }[];
  /** 0..1 bar, e.g. a pilgrim's coherence. */
  bar?: { value: number; tone?: Tone };
  disabled?: boolean;
}

export interface Meter { label: string; value: number; max: number; tone?: Tone }

export interface Hud {
  era: string;
  route: string;
  day: number;
  /** Days until PI Planning; negative when late. */
  daysLeft: number;
  mile: number;
  totalMiles: number;
  nextName: string;
  nextMiles: number;
  /** Already formatted for display, e.g. "142k", "$310". */
  credits: string;
  budget: string;
  points: string;
  patches: number;
  spares: number;
  /** True when the wallet is nearly or fully empty. */
  creditsLow: boolean;
  morale: number;
  fatigue: number;
  weather: Weather;
  pace: Pace;
  effort: Effort;
  party: { name: string; coherence: number; alive: boolean; ill: boolean }[];
}

export interface PartySprite { alive: boolean; ill: boolean; misfit: boolean }

export interface MapPoint { name: string; t: number; kind: Waypoint['kind']; passed: boolean }

export type SceneKind = 'title' | 'trail' | 'place' | 'boss' | 'prop' | 'map' | 'memorial' | 'ending';

/** What the pixel scene should show. Plain data; the renderer owns all art. */
export interface SceneSpec {
  kind: SceneKind;
  era: EraId;
  route: RouteId;
  terrain: Terrain;
  weather: Weather;
  time: TimeOfDay;
  /** The party is walking: scroll the backdrop and animate the legs. */
  moving: boolean;
  /** Living and fallen members in marching order. Empty hides the party. */
  party: PartySprite[];
  landmark?: LandmarkId;
  boss?: BossId;
  prop?: PropId;
  mood: 'normal' | 'grim' | 'festive' | 'dark';
  /** 0..1 along the route. */
  progress: number;
  /** For kind 'map'. */
  map?: MapPoint[];
  /** A short label drawn in the scene, e.g. a waypoint name. */
  caption?: string;
  /** Stable per place, for procedural variety. */
  seed: number;
}

export interface MinigameRequest {
  game: MinigameId;
  /** 0 (gentle) .. 1 (cruel). */
  difficulty: number;
  seed: number;
  era: EraId;
  /** Heading and one-line instructions, already in the era's words. */
  title: string;
  brief: string;
}

export interface MinigameResult {
  /** 0..1 */
  score: number;
  success: boolean;
}

export interface TextInput {
  label: string;
  placeholder: string;
  maxLength: number;
  value: string;
  /** Tappable suggestions that fill the field. */
  suggestions?: string[];
}

export interface View {
  /** A stable name for the current screen, for tests and styling, e.g. "title", "travel", "lodging.offers". */
  screen: string;
  title?: string;
  lines: Line[];
  cards?: Card[];
  meters?: Meter[];
  choices: Choice[];
  scene: SceneSpec;
  theme: UiTheme;
  /** Absent before a run starts. */
  hud?: Hud;
  /** When set, show a text field; submit with action `input`. Choices may still be offered beside it. */
  input?: TextInput;
  /** When set, run the minigame and report with action `minigame`. */
  minigame?: MinigameRequest;
  /**
   * When set, the party is travelling: send action `tick` every `dayMs` milliseconds until the View stops carrying
   * `travel`. The choices (e.g. "Make camp") stay available meanwhile.
   */
  travel?: { dayMs: number };
  /** One-shot sounds for this View. */
  sfx?: SfxId[];
  /** Music that should be playing. `null` = silence. Absent = leave as is. */
  music?: MusicId | null;
}

export type Action =
  | { t: 'choose'; id: string }
  | { t: 'tick' }
  | { t: 'input'; value: string }
  | { t: 'minigame'; result: MinigameResult };

export interface Engine {
  view(): View;
  /** Apply one action and return the new View. Unknown or disabled choices are ignored (same View comes back). */
  act(action: Action): View;
}

// ---------------------------------------------------------------------------------------------------------------
// Browser-side services, wired together in src/main.ts
// ---------------------------------------------------------------------------------------------------------------

/** Tiny key-value store (localStorage in the browser, a Map in tests). */
export interface KV {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** A pixel sprite as rows of palette keys. '.' is transparent. Every row has exactly `w` characters. */
export interface Sprite {
  w: number;
  h: number;
  rows: string[];
  /** Palette key (one character) -> CSS colour like "#a1b2c3". */
  pal: Record<string, string>;
}

export interface SpriteBank {
  bosses: Record<BossId, Sprite>;
  props: Record<PropId, Sprite>;
}

export interface SceneRenderer {
  /** Show this scene from now on. Cheap to call often; only reacts to changes. */
  setScene(spec: SceneSpec): void;
  /** The canvas' CSS box changed. */
  resize(): void;
  start(): void;
  stop(): void;
}

export interface AudioApi {
  /** Call from the first user gesture; browsers keep audio suspended until then. */
  unlock(): void;
  sfx(id: SfxId): void;
  music(id: MusicId | null): void;
  setEra(era: EraId): void;
  setMuted(muted: boolean): void;
  readonly muted: boolean;
}

export interface MinigameContext {
  /** An empty element to render into. Fill it; it may be any size and may be portrait or landscape. */
  host: HTMLElement;
  request: MinigameRequest;
  theme: UiTheme;
  audio: AudioApi;
  sprites: SpriteBank;
  /** Call exactly once when the game ends. */
  done(result: MinigameResult): void;
}

export interface MinigameHandle { destroy(): void }
export type MinigameFactory = (ctx: MinigameContext) => MinigameHandle;

export interface AppDeps {
  engine: Engine;
  createScene(canvas: HTMLCanvasElement): SceneRenderer;
  audio: AudioApi;
  minigames: Record<MinigameId, MinigameFactory>;
  sprites: SpriteBank;
  storage: KV;
}

export interface App {
  start(): void;
}
