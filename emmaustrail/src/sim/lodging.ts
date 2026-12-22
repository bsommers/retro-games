// Finding a room, paying for it, and what happens in the night.
import type { HotelDef, Line } from '../core/types.ts';
import { addRes, applyEffects } from './effects.ts';
import { clamp, hasTrait, living } from './state.ts';
import type { Offer } from './state.ts';
import { TUNE } from './tuning.ts';
import { upkeep } from './travel.ts';
import { here, hotelOf, line, pickWho, price, progress, say } from './world.ts';
import type { World } from './world.ts';

export type Payment = 'budget' | 'points';

export function makeOffers(w: World): Offer[] {
  const wp = here(w);
  const want = wp.hotels ?? 0;
  const pool = w.rng.shuffle(w.content.hotels.filter((h) =>
    (!h.eras || h.eras.includes(w.g.era)) && (!h.terrains || h.terrains.includes(wp.terrain))));
  // A spread of stars first, then whatever is left.
  const picked: HotelDef[] = [];
  for (const h of pool) if (picked.length < want && !picked.some((x) => x.stars === h.stars)) picked.push(h);
  for (const h of pool) if (picked.length < want && !picked.includes(h)) picked.push(h);
  // Every town has somewhere cheap, and it shows.
  const cheap = pool.find((h) => h.stars <= 2);
  if (cheap && want >= 2 && !picked.some((h) => h.stars <= 2)) picked[picked.length - 1] = cheap;

  const t = progress(w);
  const surge = 1 + TUNE.surge * t * t;
  return picked.sort((a, b) => a.stars - b.stars).map((h) => {
    const soldOut = w.rng.chance(TUNE.soldOutBase + TUNE.soldOutPerProgress * t);
    return {
      hotel: h.id,
      rate: price(w, h.rate * surge),
      soldOut,
      reason: soldOut ? soldOutReason(w) : '',
      last: !soldOut && w.rng.chance(TUNE.lastRoomChance),
      fails: 0,
    };
  });
}

export function soldOutReason(w: World): string {
  return say(w, w.rng.pick(w.content.flavor.soldOut));
}

/** The nightly rate the party actually pays. */
export function rateFor(w: World, offer: Offer): number {
  return Math.max(1, Math.round(offer.rate * (hasTrait(w.g, 'negotiator') ? TUNE.negotiator : 1)));
}

export function bill(w: World, offer: Offer, nights: number, pay: Payment): number {
  return rateFor(w, offer) * nights * (pay === 'points' ? TUNE.pointsPerUnit : 1);
}

export function canAfford(w: World, offer: Offer, nights: number, pay: Payment): boolean {
  return w.g.res[pay] >= bill(w, offer, nights, pay);
}

export function captchaDifficulty(w: World, offer: Offer): number {
  const c = TUNE.captcha;
  return clamp(
    c.base + c.perStar * hotelOf(w, offer.hotel).stars + c.perProgress * progress(w)
      + (w.g.era === 'modern' ? c.modern : 0) + (offer.last ? c.lastRoom : 0),
    0, 1,
  );
}

/** A failed proof of personhood. Two of them and the room goes to someone with a pulse. */
export function failCaptcha(w: World, offer: Offer): void {
  w.g.stats.captchaFails++;
  offer.fails++;
  offer.rate = Math.round(offer.rate * TUNE.captchaRetryMarkup);
  if (offer.fails >= TUNE.maxCaptchaFails) {
    offer.soldOut = true;
    offer.reason = say(w, 'Given to a guest who could identify a traffic light.');
  }
}

/** Pay and sleep. The price is checked by the caller. */
export function stay(w: World, offer: Offer, nights: number, pay: Payment): Line[] {
  const g = w.g;
  const hotel = hotelOf(w, offer.hotel);
  const cost = bill(w, offer, nights, pay);
  addRes(w, pay, -cost);
  if (pay === 'budget') addRes(w, 'points', cost * TUNE.pointsPerBudget);
  w.cue.push('book');
  const lines: Line[] = [
    { text: say(w, nights === 1 ? `One night at ${hotel.name}. The beds are real.` : `Two nights at ${hotel.name}. The beds are still there on the second.`), tone: 'good' },
  ];
  for (let i = 0; i < nights && living(g).length; i++) {
    lines.push(...upkeep(w, 'hotel', hotel.stars).lines);
    g.stats.hotelNights++;
    const hz = hotel.hazard;
    if (hz && living(g).length && w.rng.chance(hz.chance)) {
      const who = pickWho(w);
      lines.push(line(w, hz.outcome.text, undefined, who), ...applyEffects(w, hz.outcome.effects ?? [], who).lines);
    }
  }
  if (living(g).length) lines.push(line(w, 'The party checks out rested, and is asked to rate its stay.', 'dim'));
  g.town.lodged = true;
  g.town.offers = null;
  g.town.gig = false;
  return lines;
}

export function sleepRough(w: World): Line[] {
  const g = w.g;
  const lines = [line(w, w.rng.pick(w.content.flavor.standby), undefined, pickWho(w))];
  lines.push(...upkeep(w, 'rough').lines);
  g.stats.roughNights++;
  g.town.offers = null;
  g.town.gig = false;
  return lines;
}
