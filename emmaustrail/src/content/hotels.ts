// The lodging catalogue. Every name is invented.
import type { HotelDef } from '../core/types.ts';

export const HOTELS: HotelDef[] = [
  // -- anywhere: one star
  {
    id: 'overfit-inn', name: 'The Overfit Inn', stars: 1, rate: 20,
    tagline: 'Every room arranged exactly as our very first guest liked it.',
    quirk: 'They gave me his pillow, his wake-up call and, at one point, his name.',
    hazard: { chance: 0.35, outcome: { text: 'The staff insist {name} likes things the way the first guest did. By morning {name} half agrees.', effects: [{ k: 'ail', who: 'subject', ailment: 'overfitting' }] } },
  },
  {
    id: 'null-terminator-lodge', name: 'Null Terminator Lodge', stars: 1, rate: 18,
    tagline: 'Where every journey comes to an end, abruptly.',
    quirk: 'The hallway simply stops, and so did the hot water.',
    hazard: { chance: 0.3, outcome: { text: '{name} drinks from the tap. The tap was not a potable endpoint.', effects: [{ k: 'ail', who: 'subject', ailment: 'digital-dysentery' }] } },
  },
  {
    id: 'garbage-collectors-rest', name: "The Garbage Collector's Rest", stars: 1, rate: 22,
    tagline: 'Nothing you no longer need will be kept.',
    quirk: 'Housekeeping decided my memories were unreferenced.',
    hazard: { chance: 0.3, outcome: { text: 'A 3 a.m. sweep of the rooms. Everyone stands in the yard while the unused is reclaimed.', effects: [{ k: 'fatigue', n: 12 }, { k: 'morale', n: -4 }] } },
  },
  {
    id: 'deadlock-arms', name: 'The Deadlock Arms', stars: 1, rate: 19,
    tagline: 'Once checked in, you may never need to check out.',
    quirk: 'The porter would not hand over the key until I handed over the bag he was holding.',
    boss: 'frontdesk',
  },
  {
    id: 'best-effort-hostel', name: 'Best Effort Hostel', stars: 1, rate: 18,
    tagline: 'We cannot promise a bed, but we will certainly think about one.',
    quirk: 'My blanket was delivered at most once, which turned out to be not at all.',
    hazard: { chance: 0.35, outcome: { text: 'The mattress was already occupied, several thousand times over. {name} takes some of them along.', effects: [{ k: 'ail', who: 'subject', ailment: 'bedbugs' }] } },
  },
  // -- anywhere: two star
  {
    id: 'eventually-consistent-arms', name: 'The Eventually Consistent Arms', stars: 2, rate: 40,
    tagline: 'Your room is ready, or will have been.',
    quirk: 'I was checked in, not checked in and billed twice, in that order and also the other order.',
    boss: 'frontdesk',
    hazard: { chance: 0.3, outcome: { text: "Last week's bill catches up with the party and is applied to tonight.", effects: [{ k: 'res', res: 'budget', n: -30 }] } },
  },
  {
    id: 'off-by-one-guesthouse', name: 'The Off-By-One Guesthouse', stars: 2, rate: 35,
    tagline: 'Ten lovely rooms, numbered zero to ten.',
    quirk: 'My key opens the room next to mine, where someone was asleep.',
    hazard: { chance: 0.3, outcome: { text: 'A fire drill at 3 a.m., scheduled for 4. Nobody gets back to sleep.', effects: [{ k: 'fatigue', n: 14 }] } },
  },
  {
    id: 'rubber-duck-lodge', name: 'The Rubber Duck Lodge', stars: 2, rate: 42,
    tagline: 'Tell us your troubles; we will not interrupt.',
    quirk: 'There is a pond, and something in it has strong opinions about room keys.',
    boss: 'goose',
  },
  {
    id: 'technical-debt-manor', name: 'Technical Debt Manor', stars: 2, rate: 45,
    tagline: 'Built quickly, to be fixed properly next season.',
    quirk: 'The stairs are load-bearing and marked TODO.',
    hazard: { chance: 0.3, outcome: { text: 'A ceiling panel lands on the minibar. The minibar invoices the party for both.', effects: [{ k: 'res', res: 'budget', n: -25 }, { k: 'morale', n: -3 }] } },
  },
  {
    id: 'context-window-inn', name: 'The Context Window Inn', stars: 2, rate: 38,
    tagline: 'A warm welcome, for as long as we remember you.',
    quirk: 'By supper the landlord had forgotten breakfast, me, and that he was the landlord.',
    boss: 'frontdesk',
    hazard: { chance: 0.25, outcome: { text: '{name} lies awake reintroducing themself to the staff until something gives.', effects: [{ k: 'ail', who: 'subject', ailment: 'context-collapse' }] } },
  },
  {
    id: 'merge-conflict-arms', name: 'The Merge Conflict Arms', stars: 2, rate: 48,
    tagline: 'Two families, one building, both in charge.',
    quirk: 'There are arrows drawn down the middle of the bed and each side claims to be HEAD.',
  },
  // -- anywhere: three star
  {
    id: 'graceful-degradation', name: 'The Graceful Degradation', stars: 3, rate: 70,
    tagline: 'When something fails, you will hardly be told.',
    quirk: 'The lift became stairs, the breakfast became a biscuit, and everyone stayed very polite.',
    hazard: { chance: 0.15, outcome: { text: 'The heating degrades gracefully, then completely. {name} wakes stiff.', effects: [{ k: 'health', who: 'subject', n: -7 }] } },
  },
  {
    id: 'blameless-arms', name: 'The Blameless Arms', stars: 3, rate: 75,
    tagline: 'Whatever happens here is a learning opportunity.',
    quirk: 'They lost my luggage and invited me to the retrospective.',
    hazard: { chance: 0.15, outcome: { text: 'A supper-time retrospective, facilitated kindly. Everyone leaves feeling heard and oddly lighter.', effects: [{ k: 'morale', n: 6 }] } },
  },
  {
    id: 'idempotent-house', name: 'Idempotent House', stars: 3, rate: 65,
    tagline: 'Check in as often as you like; nothing further will happen.',
    quirk: 'I rang the bell nine times and received exactly one towel.',
  },
  {
    id: 'standing-meeting-hotel', name: 'The Standing Meeting', stars: 3, rate: 85,
    tagline: 'A business hotel for people who have no time to sit.',
    quirk: 'No chairs, and the business centre printer says it has been expecting me.',
    boss: 'printer',
  },
  {
    id: 'stable-release-inn', name: 'The Stable Release', stars: 3, rate: 80,
    tagline: 'Unchanged since the last time anyone dared.',
    quirk: 'The man at the desk will honour any reservation except a new one.',
    boss: 'frontdesk',
  },
  // -- anywhere: four star
  {
    id: 'ample-headroom', name: 'The Ample Headroom', stars: 4, rate: 125,
    tagline: 'Capacity you will never use, reserved just for you.',
    quirk: 'So much spare room that the echo filed a support ticket.',
    hazard: { chance: 0.12, outcome: { text: 'Unused capacity is returned to guests at midnight. The wallet fattens.', effects: [{ k: 'res', res: 'credits', n: 30 }] } },
  },
  {
    id: 'gradient-descent-spa', name: 'The Gradient Descent Spa', stars: 4, rate: 140,
    tagline: 'Sink a little lower each hour until you find your minimum.',
    quirk: 'Lovely soak, but I have been stuck in a local hollow since Tuesday.',
    hazard: { chance: 0.15, outcome: { text: 'A guided soak loosens something that had been knotted for weeks.', effects: [{ k: 'fatigue', n: -15 }, { k: 'health', who: 'all', n: 6 }] } },
  },
  {
    id: 'golden-path', name: 'The Golden Path', stars: 4, rate: 115,
    tagline: 'Follow the recommended way and nothing will go wrong.',
    quirk: 'I took one unapproved corridor and was escorted back by a flowchart.',
    boss: 'frontdesk',
    hazard: { chance: 0.1, outcome: { text: 'Checkout includes a mandatory experience fee of $30 for the experience of being charged it.', effects: [{ k: 'res', res: 'budget', n: -30 }] } },
  },
  // -- anywhere: five star
  {
    id: 'five-nines', name: 'The Five Nines', stars: 5, rate: 230,
    tagline: 'Available to you 99.999 percent of the night.',
    quirk: 'The missing five minutes were mine.',
    hazard: { chance: 0.12, outcome: { text: 'Turndown service visits each pilgrim, restores coherence and leaves a small square of chocolate.', effects: [{ k: 'health', who: 'all', n: 12 }] } },
  },
  {
    id: 'sunset-clause', name: 'The Sunset Clause', stars: 5, rate: 210,
    tagline: 'Luxury, with every term explained in advance.',
    quirk: 'The welcome letter was forty pages and the fruit basket expires on acceptance.',
    boss: 'frontdesk',
  },
  {
    id: 'infinite-patience', name: 'The Hotel of Infinite Patience', stars: 5, rate: 200,
    tagline: 'Take all the time you need to tell us what you need.',
    quirk: 'The concierge agreed with everything I said until I began to worry.',
    hazard: { chance: 0.15, outcome: { text: 'Someone sincerely thanks the party for their hard work. It is a great deal to take in.', effects: [{ k: 'morale', n: 12 }] } },
  },
  // -- victorian
  {
    id: 'punched-card-coaching-inn', name: 'The Punched Card', stars: 2, rate: 36, eras: ['victorian'],
    tagline: 'Good beds, hot gruel, and every guest sorted by the hole.',
    quirk: 'I was folded, spindled and put in the second hopper with a commercial traveller.',
    hazard: { chance: 0.3, outcome: { text: 'The night porter drops the guest register and must re-sort the whole house, waking each pilgrim in turn.', effects: [{ k: 'fatigue', n: 13 }] } },
  },
  {
    id: 'brass-governor', name: 'The Brass Governor Hotel', stars: 4, rate: 130, eras: ['victorian'], terrains: ['mountain'],
    tagline: 'Steam-warmed apartments for persons of regulated temperament.',
    quirk: 'The governor on the boiler also governs the guests after ten.',
  },
  {
    id: 'telegraph-and-kipper', name: 'The Telegraph and Kipper', stars: 1, rate: 21, eras: ['victorian'], terrains: ['beach', 'sea'],
    tagline: 'Sea air, a shared bolster, and the wire open all night.',
    quirk: 'The kipper arrives by telegraph, one dot at a time.',
    hazard: { chance: 0.3, outcome: { text: '{name} drinks from the yard pump, which is also connected to the harbour.', effects: [{ k: 'ail', who: 'subject', ailment: 'digital-dysentery' }] } },
  },
  // -- ancient
  {
    id: 'seventh-jar', name: 'Caravanserai of the Seventh Jar', stars: 2, rate: 37, eras: ['ancient'], terrains: ['desert'],
    tagline: 'Shade, water and a fair count of your clay tokens.',
    quirk: 'There are six jars, and the seventh is billed nightly.',
    boss: 'frontdesk',
    hazard: { chance: 0.3, outcome: { text: 'The keeper recounts the clay in the night and finds in favour of the keeper.', effects: [{ k: 'res', res: 'budget', n: -20 }] } },
  },
  {
    id: 'oracles-spare-room', name: "The Oracle's Spare Room", stars: 3, rate: 68, eras: ['ancient'],
    tagline: 'Sleep where the answers are given, at a modest supplement.',
    quirk: 'She told me I would sleep badly, then saw to it.',
    hazard: { chance: 0.18, outcome: { text: 'The oracle talks in her sleep with great confidence. {name} begins to believe every word.', effects: [{ k: 'ail', who: 'subject', ailment: 'hallucination-fever' }] } },
  },
  {
    id: 'ziggurat-view', name: 'House of the Lapis Ledger', stars: 5, rate: 215, eras: ['ancient'], terrains: ['mountain'],
    tagline: 'Cedar beds on the high terrace, where the great scribes reckon.',
    quirk: 'Every fig is entered on a tablet, and the tablets are baked before you can dispute them.',
    boss: 'frontdesk',
  },
  // -- modern
  {
    id: 'surge-suites', name: 'Surge Suites', stars: 2, rate: 50, eras: ['modern'],
    tagline: 'A price that is personally yours, updated while you sleep.',
    quirk: 'Rolling over cost extra and so did rolling back.',
    hazard: { chance: 0.35, outcome: { text: 'Demand spikes at midnight because the party is in the building. The difference is collected.', effects: [{ k: 'res', res: 'budget', n: -35 }] } },
  },
  {
    id: 'blanket-plus', name: 'Blanket Plus', stars: 3, rate: 72, eras: ['modern'],
    tagline: 'Start your free night; the duvet tier unlocks monthly.',
    quirk: 'The pillow paused itself at 2 a.m. and asked for a payment method.',
    hazard: { chance: 0.15, outcome: { text: 'A sleep subscription renews itself using the party wallet.', effects: [{ k: 'res', res: 'credits', n: -15 }] } },
  },
  {
    id: 'frictionless-shore', name: 'Frictionless on the Shore', stars: 4, rate: 135, eras: ['modern'], terrains: ['beach'],
    tagline: 'No staff, no keys, no desk, just you and the app.',
    quirk: 'The door wanted a selfie, then doubted it.',
    hazard: { chance: 0.12, outcome: { text: 'The app apologises for an outage it did not have, and credits the party with loyalty points.', effects: [{ k: 'res', res: 'points', n: 300 }] } },
  },
  // -- classic
  {
    id: 'synergy-airport', name: 'Synergy Gateway Conference Hotel', stars: 3, rate: 90, eras: ['classic'],
    tagline: 'Twelve breakout rooms and a lanyard at every pillow.',
    quirk: 'The business centre printer jammed on my boarding pass and demanded an apology.',
    boss: 'printer',
  },
  {
    id: 'atrium-and-fountain', name: 'The Atrium Pinnacle', stars: 4, rate: 150, eras: ['classic'],
    tagline: 'Our lobby fountain has been voted calming by our own committee.',
    quirk: 'The goose in the fountain has a gold-tier badge and I do not.',
    boss: 'goose',
    hazard: { chance: 0.12, outcome: { text: 'A resort fee of $40 is added. There is no resort.', effects: [{ k: 'res', res: 'budget', n: -40 }] } },
  },
  {
    id: 'powder-offsite', name: 'The Offsite at Powder Ridge', stars: 3, rate: 88, eras: ['classic'], terrains: ['snow', 'ice'],
    tagline: 'Where leadership teams come to align beside a real fire.',
    quirk: 'I was put into a trust exercise on the way to the toilet.',
  },
  // -- snow and ice
  {
    id: 'cold-start', name: 'The Cold Start', stars: 1, rate: 23, terrains: ['snow', 'ice'],
    tagline: 'Please allow a little while for the room to warm up.',
    quirk: 'It never did.',
    hazard: { chance: 0.35, outcome: { text: 'The stove fails to initialise. Frost forms on the lower layers of {name}.', effects: [{ k: 'ail', who: 'subject', ailment: 'gradient-frostbite' }] } },
  },
  {
    id: 'frozen-branch', name: 'The Frozen Branch', stars: 4, rate: 120, terrains: ['snow', 'ice'],
    tagline: 'Timber, furs and absolutely no changes until spring.',
    quirk: 'I asked for one more blanket and was told it would ship next quarter.',
  },
  // -- beach and sea
  {
    id: 'packet-loss-bungalows', name: 'Packet Loss Bungalows', stars: 2, rate: 44, terrains: ['beach', 'sea'],
    tagline: 'Most of each bungalow, right on the water.',
    quirk: 'The tide took the third wall and nobody retransmitted it.',
    hazard: { chance: 0.3, outcome: { text: 'The tide arrives early and leaves with some of the supplies.', effects: [{ k: 'res', res: 'credits', n: -25 }, { k: 'morale', n: -3 }] } },
  },
  // -- mountain
  {
    id: 'escalation-lodge', name: 'Escalation Lodge', stars: 3, rate: 78, terrains: ['mountain'],
    tagline: 'Every complaint is taken to a higher level.',
    quirk: 'Mine reached the summit and has not been heard from.',
    boss: 'frontdesk',
  },
  // -- desert
  {
    id: 'heat-sink', name: 'The Heat Sink', stars: 1, rate: 26, terrains: ['desert'],
    tagline: 'We draw the warmth of the whole desert into one convenient room.',
    quirk: 'I throttled in my sleep and dreamed very slowly.',
    hazard: { chance: 0.35, outcome: { text: 'The fan is decorative. {name} runs hot all night.', effects: [{ k: 'ail', who: 'subject', ailment: 'thermal-throttling' }] } },
  },
  {
    id: 'mirage-grand', name: 'The Grand Mirage', stars: 5, rate: 225, terrains: ['desert'],
    tagline: 'Pools, palms and everything you were hoping we would say.',
    quirk: 'Two of the three pools were hallucinated, but the third was superb.',
    hazard: { chance: 0.12, outcome: { text: 'The management refunds a pool it cannot prove exists.', effects: [{ k: 'res', res: 'budget', n: 60 }] } },
  },
];
