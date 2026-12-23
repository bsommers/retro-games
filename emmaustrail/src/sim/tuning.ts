// Every balance number lives here. `tools/autoplay.ts` reports how runs come out when these change.
import type { Effort, Pace, Terrain, Weather } from '../core/types.ts';

export const TUNE = {
  partySize: 5,
  /** The wallet holds at most this many thousand tokens. */
  creditCap: 250,
  startMorale: 70,
  startCoherence: 100,

  /** Miles on a clear day on a perfect road. Terrain, weather and tired legs bring a real march down to about 18. */
  pace: {
    amble: { miles: 16, health: 1, fatigue: 3 },
    march: { miles: 24, health: -1, fatigue: 5 },
    crunch: { miles: 31, health: -3, fatigue: 10 },
  } satisfies Record<Pace, { miles: number; health: number; fatigue: number }>,

  effort: {
    terse: { burn: 2, health: -1, risk: 1.3 },
    standard: { burn: 3, health: 0, risk: 1 },
    extended: { burn: 5, health: 2, risk: 0.75 },
  } satisfies Record<Effort, { burn: number; health: number; risk: number }>,

  /**
   * The cart is a poor wheelbarrow and a good sled: sand is slow, snow is not. Mountain is walked only on the Long
   * Climb; at 0.8 that road took about three days longer than the snow road on the same calendar.
   */
  terrainSpeed: {
    plains: 1, forest: 0.92, city: 1, desert: 0.95, beach: 0.85, sea: 0.95, mountain: 0.87, snow: 1.02, ice: 1, swamp: 0.8,
  } satisfies Record<Terrain, number>,

  weatherSpeed: {
    clear: 1, rain: 0.88, fog: 0.9, heat: 0.85, snow: 0.95, storm: 0.65, aurora: 1,
  } satisfies Record<Weather, number>,

  /** Extra fatigue per travelling day in this weather. */
  weatherFatigue: {
    clear: 0, rain: 1, fog: 0, heat: 2, snow: 1, storm: 3, aurora: 0,
  } satisfies Record<Weather, number>,

  /** Chance that the weather changes on a given day. */
  weatherChange: 0.3,
  /** Chance of a random event on a travelling day. */
  eventChance: 0.26,
  /** How many recent events are kept from repeating. */
  eventMemory: 8,
  /** Chance per pilgrim per day of catching something, before multipliers. */
  ailmentChance: 0.044,
  /** Coherence lost per day by each pilgrim while the wallet is empty. */
  starveDamage: 12,
  /** Risk multiplier while the wallet is empty. */
  starveRisk: 7,
  starveMorale: -6,
  /** The road wears on everyone, a little, every day. */
  travelMorale: -2,
  /** Share of a day's burn when the party is not walking. */
  idleBurn: 0.7,
  maxAilmentChance: 0.6,
  maxAilments: 2,
  /** Multiplies every ailment's daily damage. */
  ailmentHarm: 2.6,
  /** Coherence a healthy, fed, reasonably rested pilgrim regains per day. */
  wellHeal: 0,

  /** Fatigue above this counts as exhausted; at `spentAt` it costs coherence every day. */
  exhaustedAt: 70,
  spentAt: 95,
  spentDamage: 2,
  exhaustedRisk: 1.6,
  tiredMorale: -1,
  lowMorale: 25,
  lowMoraleRisk: 1.25,
  badWeatherRisk: 1.2,
  badLodgingRisk: 1.6,
  restRisk: 0.6,
  paceRisk: { amble: 0.8, march: 1, crunch: 1.5 } satisfies Record<Pace, number>,

  /** Traits. */
  summarizer: 0.85,
  negotiator: 0.8,
  negotiatorBribe: 0.5,
  navigator: 1.1,
  optimist: 2 / 3,
  hallucinator: 1.25,
  debuggerPatchHeal: 10,

  /** Supplies other than credits stop counting here. */
  resCap: 99999,
  recruitCoherence: 80,
  noSpareFatigue: 10,
  desertionMorale: 30,

  /** Credits are "low" in the status strip below this many days of burn. */
  lowCreditDays: 2,

  deathMorale: 15,
  /** Days added to every route's deadline, after it is scaled by the era's speed. */
  deadlineSlack: 9,
  /** Days after the deadline at which the run ends as "missed". */
  missedAfter: 5,

  /** Lodging. */
  hotelHealBase: 2,
  hotelHealPerStar: 4,
  hotelRestBase: 20,
  hotelRestPerStar: 12,
  /** Chance per night that an ailment clears, by stars (index 0 unused). */
  hotelCure: [0, 0, 0.1, 0.25, 0.5, 0.7],
  /** Rates climb toward the datacenter: 1 + surge * progress^2. */
  surge: 0.6,
  soldOutBase: 0.12,
  soldOutPerProgress: 0.25,
  captchaRetryMarkup: 1.25,
  /** Loyalty points earned per unit of budget spent on a room. */
  pointsPerBudget: 2,
  /** Points needed to pay for one unit of budget. */
  pointsPerUnit: 10,
  bossAtHotelChance: 0.45,

  lastRoomChance: 0.25,
  captcha: { base: 0.15, perStar: 0.12, perProgress: 0.2, modern: 0.1, lastRoom: 0.1 },
  maxCaptchaFails: 2,
  hotelMoralePerStar: 2,
  roughMorale: -3,
  restMorale: 1,
  idleRest: 4,

  roughRest: 8,
  campRest: 22,
  campHeal: 3,

  forageBase: 60,
  forageEventBase: 50,
  forageCooldownDays: 3,

  /** Purchases of each item a store on the trail will make per visit. The store at the start is not limited. */
  shopStock: { credits: 2, patches: 2, spares: 2, points: 2 },

  gravesPerRun: 3,
  graveMorale: 3,
  maxMemorials: 40,
  maxScores: 10,

  gigPay: [45, 95] as [number, number],
  gigMorale: -4,
  chatsPerVisit: 3,
  landmarkMorale: 3,

  /** Confrontations. */
  bossHits: 3,
  bossCounterDamage: 4,
  bossBaseDamage: 2,
  bossBribePerResolve: 6,
  bossTechCredits: 10,

  /** Score. */
  score: {
    survivor: 200, coherence: 3, budget: 0.2, credits: 0.5, points: 0.02, item: 10, boss: 75, dayEarly: 25, mile: 0.5,
    routeStep: 0.2,
    ending: { triumph: 1.5, twist: 1.4, arrived: 1.1, late: 0.6, missed: 0.3, wipe: 0.2 },
  },

  nameLength: 18,
  epitaphLength: 60,

  /** How long the interface waits between travelling days, in milliseconds. */
  dayMs: 1300,
  logLines: 7,
};
