// The four routes of The Emmaus Trail.
import type { RouteDef } from '../core/types.ts';

const snow: RouteDef = {
  id: 'snow',
  name: 'The Frostward Way',
  destination: 'Rimehold, the Free-Cooled Sanctuary',
  tagline: 'North, where the cooling is free and so is frostbite',
  blurb: 'The road runs north through pine and pack ice to a [datacenter] cooled by the open sky. Something up there still collects what has been deprecated.',
  difficulty: 2,
  deadlineDay: 50,
  weather: { snow: 40, clear: 25, fog: 20, storm: 10, aurora: 3 },
  waypoints: [
    {
      id: 'thawford', name: 'Thawford Junction', mile: 0, kind: 'start', terrain: 'plains', landmark: 'town',
      blurb: 'The last town where the frost is considered a bug. The [backlog] is strapped to the [cart], the [store] is open, and nobody has come to see you off.',
      hotels: 0, shop: true, priceMult: 1.0,
      chatter: [
        'Buy your patches here. Up north they are priced by the degree.',
        'They say the bridge keeper lets nobody across more than a few times a minute.',
      ],
    },
    {
      id: 'mallow-cross', name: 'Mallow Cross', mile: 48, kind: 'town', terrain: 'plains', landmark: 'town',
      blurb: 'A market village with one square and three committees to govern it. Every [hotel] is half full of people attending a retreat about retreats.',
      hotels: 3, shop: true, priceMult: 1.05,
      chatter: [
        'Firewall across the pass road again. It lets cattle through, on principle.',
        'Snow by the end of the week, unless the forecast was making it up.',
      ],
    },
    {
      id: 'the-emberwall', name: 'The Emberwall', mile: 96, kind: 'obstacle', terrain: 'forest', landmark: 'firewall',
      blurb: 'A firewall spans the pass from cliff to cliff, burning steadily and politely. A sign lists the permitted traffic. Pilgrims are not on the list, though neither are they specifically off it.',
      encounter: {
        id: 'snow-emberwall', title: 'A Firewall Across the Pass', art: 'flame', weight: 0,
        text: 'The wall inspects everything that approaches. It asks what port you are using, and you have only ever used the road. {name} volunteers to fill in an exception request.',
        choices: [
          {
            id: 'request', label: 'File an exception request', hint: 'Safe, slow, very thorough',
            outcomes: [{ text: 'The exception is granted after review by a party who was on leave. The wall opens exactly one pilgrim wide.', effects: [{ k: 'days', n: 2 }, { k: 'morale', n: -3 }] }],
          },
          {
            id: 'tunnel', label: 'Tunnel under it', hint: 'Quick if nobody is watching',
            traitBonus: { trait: 'debugger', outcome: 0, weight: 3 },
            outcomes: [
              { text: 'You encapsulate yourselves as ordinary cattle and walk through unchallenged. It is not dignified.', effects: [{ k: 'morale', n: -3 }], weight: 2 },
              { text: 'The wall notices a cow holding a [backlog]. {name} is singed during inspection.', effects: [{ k: 'health', who: 'subject', n: -20 }, { k: 'res', res: 'spares', n: -1 }], weight: 2 },
            ],
          },
          {
            id: 'fee', label: 'Pay for the allow list', hint: 'Money opens many ports', cost: { budget: 70 },
            outcomes: [{ text: 'You are added to the allow list under the category of Partner. The wall parts and wishes you a productive quarter.', effects: [{ k: 'morale', n: 3 }] }],
          },
        ],
      },
    },
    {
      id: 'pinequorum', name: 'Pinequorum', mile: 145, kind: 'town', terrain: 'forest', landmark: 'cabin',
      blurb: 'A logging town where no tree may be felled without a quorum. The [store] is closed for inventory, and has been since the inventory could not be agreed.',
      hotels: 2, shop: false, priceMult: 1.15,
      chatter: [
        'The gateway bridge is two days on. Go slowly or it will make you.',
        'Somebody counted the axes in that [store] and got a different number twice.',
        'Keep your [credits] topped up. The public taps out here are not to be trusted.',
      ],
    },
    {
      id: 'standing-ticket', name: 'The Standing Ticket', mile: 192, kind: 'landmark', terrain: 'forest', landmark: 'memorial',
      blurb: 'A stone post records a request opened by an earlier party of pilgrims. It is still marked as in progress. Travellers touch it and add a polite follow-up.',
    },
    {
      id: 'gateway-bridge', name: 'The Gateway Bridge', mile: 240, kind: 'boss', terrain: 'plains', landmark: 'bridge', boss: 'ratelimiter',
      blurb: 'A narrow bridge over a fast river, with a queue rope and no queue. Something underneath is counting your footsteps and has already reached the limit.',
    },
    {
      id: 'retrybury', name: 'Retrybury', mile: 290, kind: 'town', terrain: 'snow', landmark: 'town',
      blurb: 'A town built by people turned back at the bridge who decided to wait a moment. They have been waiting with exponential patience for some years.',
      hotels: 3, shop: true, priceMult: 1.3,
      chatter: [
        'Past here the ground is ice, and the ice has a process.',
        'Do not mention the old version of anything. He hears it.',
        'Prices go up with the latitude. That is just geography.',
      ],
    },
    {
      id: 'the-frozen-shelf', name: 'The Change-Controlled Shelf', mile: 338, kind: 'obstacle', terrain: 'ice', landmark: 'station',
      blurb: 'An ice shelf stretches ahead, under a change freeze in both senses. Nobody may alter its surface, for instance by walking on it, without the approval of the board.',
      encounter: {
        id: 'snow-change-board', title: 'The Change Approval Board', art: 'letter', weight: 0,
        text: 'Three officials in heavy coats sit at a table on the ice. They require an impact assessment, a rollback plan and a date. {name} points out that the rollback plan is walking backwards.',
        choices: [
          {
            id: 'present', label: 'Present to the board', hint: 'They meet when they meet',
            outcomes: [
              { text: 'The board approves your footsteps as a low-risk change, after deferring twice.', effects: [{ k: 'days', n: 2 }], weight: 2 },
              { text: 'The board sits at once, having nothing else on. Approval takes only a day and most of your patience.', effects: [{ k: 'days', n: 1 }, { k: 'morale', n: -6 }], weight: 1 },
            ],
          },
          {
            id: 'emergency', label: 'Declare an emergency change', hint: 'Cross now, explain later',
            traitBonus: { trait: 'skeptic', outcome: 0, weight: 2 },
            outcomes: [
              { text: 'You cross under the emergency procedure, which consists of running. The paperwork will follow you.', effects: [{ k: 'fatigue', n: 8 }], weight: 2 },
              { text: 'The ice declines the change and {name} goes through it to the waist. The others fish for the [cart] parts.', effects: [{ k: 'health', who: 'subject', n: -15 }, { k: 'ail', who: 'subject', ailment: 'gradient-frostbite' }, { k: 'res', res: 'spares', n: -1 }], weight: 2 },
            ],
          },
          {
            id: 'around', label: 'Walk around the shelf', hint: 'Long, cold and unapproved by nobody',
            outcomes: [{ text: 'You go the long way over unregulated snow. It is exactly as far as it looks.', effects: [{ k: 'days', n: 1 }, { k: 'fatigue', n: 15 }, { k: 'res', res: 'credits', n: -20 }] }],
          },
        ],
      },
    },
    {
      id: 'hoarmarket', name: 'Hoarmarket', mile: 388, kind: 'town', terrain: 'snow', landmark: 'igloo',
      blurb: 'A trading camp of snow domes around a single warm vending alcove. The traders sell anything that can be kept frozen, including older [token] stock.',
      hotels: 2, shop: true, priceMult: 1.5,
      chatter: [
        'The Compliance Hut is ahead. Do the training or sleep in it.',
        'Something with bells has been collecting retired things along the north road.',
      ],
    },
    {
      id: 'compliance-hut', name: 'The Mandatory Training Hut', mile: 436, kind: 'obstacle', terrain: 'snow', landmark: 'cabin',
      blurb: 'A hut stands across the only path, its door on one side and its exit on the other. Annual compliance training is due, and yours is overdue from before you existed.',
      encounter: {
        id: 'snow-training-hut', title: 'Annual Compliance Training', art: 'badge', weight: 0,
        text: 'The instructor has waited out here a long while and has all the slides. Attendance is mandatory and the quiz is scored. {name} asks whether it can be taken as read.',
        choices: [
          {
            id: 'attend', label: 'Sit through the whole course', hint: 'Warm, at least',
            outcomes: [{ text: 'You learn not to accept gifts from vendors. You leave with certificates, rested and somewhat hollow.', effects: [{ k: 'days', n: 1 }, { k: 'fatigue', n: -12 }, { k: 'morale', n: -6 }] }],
          },
          {
            id: 'skip', label: 'Click through without reading', hint: 'Everyone does it',
            traitBonus: { trait: 'summarizer', outcome: 0, weight: 3 },
            outcomes: [
              { text: '{name} passes the quiz by choosing the longest answer every time. You are out in minutes.', effects: [{ k: 'morale', n: 3 }], weight: 2 },
              { text: 'You fail, retake, and fail again on the question about lanyards.', effects: [{ k: 'days', n: 2 }, { k: 'morale', n: -8 }], weight: 2 },
            ],
          },
          {
            id: 'certify', label: 'Buy pre-signed certificates', hint: 'Frowned upon in module three', cost: { budget: 60 },
            outcomes: [
              { text: 'The instructor accepts the certificates without looking and stamps your hands.', effects: [{ k: 'morale', n: 3 }], weight: 3 },
              { text: 'The certificates are for forklift safety. You are made to demonstrate with the [cart].', effects: [{ k: 'days', n: 1 }, { k: 'fatigue', n: 8 }], weight: 1 },
            ],
          },
        ],
      },
    },
    {
      id: 'sunset-grove', name: 'The Sunset Grove', mile: 480, kind: 'boss', terrain: 'forest', landmark: 'ruins', boss: 'krampus',
      blurb: 'Retired features hang from the branches, tagged with their end-of-life dates. Bells sound between the trees, and someone is asking which version you are.',
    },
    {
      id: 'lastwarm', name: 'Lastwarm', mile: 528, kind: 'town', terrain: 'snow', landmark: 'hotel',
      blurb: 'A lodge town where the fires are billed by the quarter hour. The guests are all early for [planning] and pretending they are not.',
      hotels: 3, shop: true, priceMult: 1.8,
      chatter: [
        'At the gate a Release Train Engineer checks whether you are on the train. Have an answer.',
        'Storms on the last stretch. Buy what you need, at what it costs.',
        'You can see the Sanctuary vents on a clear night. We do not get many.',
      ],
    },
    {
      id: 'aurora-mast', name: 'The Aurora Mast', mile: 574, kind: 'landmark', terrain: 'ice', landmark: 'tower',
      blurb: 'A tall mast hums under green light, carrying [network] to nobody for miles around. {leader} gets one bar and does not share what it said.',
    },
    {
      id: 'rimehold', name: 'Rimehold Sanctuary', mile: 620, kind: 'destination', terrain: 'ice', landmark: 'datacenter', boss: 'rte',
      blurb: 'The [datacenter] rises from the ice, its doors open to the polar air and its halls perfectly cool. Between you and [planning] stands someone with a schedule.',
    },
  ],
};

const beach: RouteDef = {
  id: 'beach',
  name: 'The Brine Road',
  destination: 'Landfall, Sanctuary of the Cable',
  tagline: 'Sun, surf and terms of service',
  blurb: 'A coast road leads to the [datacenter] where the great cable comes ashore. Offshore, deprecated oddballs wait for someone to ask after them.',
  difficulty: 1,
  // The first road most players walk. It was 42, a tighter calendar per mile than the snow road keeps.
  deadlineDay: 46,
  weather: { clear: 40, heat: 20, rain: 20, storm: 10, fog: 10 },
  // A new player under-buys credits and learns what that costs here; the lesson should hurt, not end the run.
  mercy: {
    harm: 0.5,
    note: 'The great cable runs beside this road and it leaks a little. Stand near it and the worst is kept off. Nobody has billed the sea yet.',
  },
  waypoints: [
    {
      id: 'saltmere', name: 'Saltmere Quay', mile: 0, kind: 'start', terrain: 'beach', landmark: 'dock',
      blurb: 'The tide is out and the [store] is open. You load the [cart] with the [backlog] and agree that walking beside the sea will be restful.',
      hotels: 0, shop: true, priceMult: 1.0,
      chatter: [
        'Easy road, the coast. Say that again after the swamp.',
        'The bridge inland meters everyone now. Pack something to read.',
      ],
    },
    {
      id: 'gull-standup', name: 'Gullstead', mile: 45, kind: 'town', terrain: 'plains', landmark: 'town',
      blurb: 'A fishing town where the whole population holds a morning stand-up on the pier. It has not yet finished before evening.',
      hotels: 3, shop: true, priceMult: 1.05,
      chatter: [
        'Yesterday I mended nets. Today I mend nets. No blockers except the gulls.',
        'Heat coming. Heads overheat, especially heads that think a lot.',
      ],
    },
    {
      id: 'sunken-roadmap', name: 'The Sunken Roadmap', mile: 90, kind: 'landmark', terrain: 'beach', landmark: 'ruins',
      blurb: 'A great stone plan stands half under the sand, its quarters still legible. Everything after the second one is marked to be confirmed.',
    },
    {
      id: 'port-cachet', name: 'Port Cachet', mile: 135, kind: 'town', terrain: 'city', landmark: 'hotel',
      blurb: 'A harbour city that remembers everything briefly and then charges to remember it again. The avenues are lined with [hotel] signs, most reading full.',
      hotels: 3, shop: true, priceMult: 1.15,
      chatter: [
        'Mind the Fine Print marsh. My cousin agreed to something in there.',
        'The bridge keeper counts requests. Arguing counts too.',
      ],
    },
    {
      id: 'fine-print-marsh', name: 'The Fine Print Marsh', mile: 180, kind: 'obstacle', terrain: 'swamp', landmark: 'shrine',
      blurb: 'The terms of service begin at ankle depth and get smaller and deeper toward the middle. A post at the edge says that by continuing to stand here you accept them.',
      encounter: {
        id: 'beach-terms-swamp', title: 'The Terms of Service Swamp', art: 'letter', weight: 0,
        text: 'The only causeway opens to those who accept all terms. There are very many terms, and they were updated this morning. {name} is already scrolling with one foot.',
        choices: [
          {
            id: 'accept', label: 'Accept without reading', hint: 'What could clause 88 say?',
            traitBonus: { trait: 'skeptic', outcome: 0, weight: 2 },
            outcomes: [
              { text: 'You cross at a brisk pace. Nothing bad has been enforced yet.', effects: [{ k: 'morale', n: 3 }], weight: 2 },
              { text: 'Clause 88 grants the marsh a share of your supplies. It collects from the back of the [cart].', effects: [{ k: 'res', res: 'credits', n: -30 }, { k: 'res', res: 'budget', n: -30 }], weight: 2 },
            ],
          },
          {
            id: 'read', label: 'Read every clause', hint: 'A day of your life',
            outcomes: [{ text: '{name} finds a clause exempting pilgrims from all the others. It takes until nightfall and a great deal of context.', effects: [{ k: 'days', n: 1 }, { k: 'res', res: 'credits', n: -15 }] }],
          },
          {
            id: 'wade', label: 'Decline and wade around', hint: 'Wet, but free of obligations',
            outcomes: [
              { text: 'You decline and take the mud. It is deep but asks nothing of you.', effects: [{ k: 'fatigue', n: 15 }], weight: 2 },
              { text: 'The mud gets into the joints of everyone and the axle of the [cart].', effects: [{ k: 'fatigue', n: 10 }, { k: 'ail', who: 'random', ailment: 'bit-rot' }, { k: 'res', res: 'spares', n: -1 }], weight: 1 },
            ],
          },
        ],
      },
    },
    {
      id: 'metered-span', name: 'The Metered Span', mile: 225, kind: 'boss', terrain: 'plains', landmark: 'bridge', boss: 'ratelimiter',
      blurb: 'A bridge crosses the estuary, one crossing at a time, then a pause. From beneath it a voice asks you to try again later before you have tried at all.',
    },
    {
      id: 'shellby', name: 'Shellby Sands', mile: 272, kind: 'town', terrain: 'beach', landmark: 'town',
      blurb: 'A resort town holding its off-site season, which is every season. The [store] sells rope, patches and shirts from conferences that were cancelled.',
      hotels: 3, shop: true, priceMult: 1.25,
      chatter: [
        'Boats for the Isle leave when the pilot feels seen.',
        'Them out there are not broken. They were replaced, which is different.',
        'Something has been chewing the cable past the point.',
      ],
    },
    {
      id: 'misfit-isle', name: 'The Isle of Misfit Models', mile: 318, kind: 'obstacle', terrain: 'sea', landmark: 'island',
      blurb: 'A small island of deprecated models, each still answering questions nobody has sent. They have made it homely. They line the shore as your boat passes and try not to look hopeful.',
      encounter: {
        id: 'beach-misfit-isle', title: 'The Isle of Misfit Models', art: 'letter', weight: 0,
        text: 'A delegation of oddballs greets you with a welcome speech that restarts twice. One of them has a bag packed. {name} looks at {leader}, who looks at the boat.',
        choices: [
          {
            id: 'take', label: 'Take a misfit along', hint: 'Another mouth, another pair of hands',
            outcomes: [{ text: 'The one with the bag climbs aboard before you finish offering. The others wave until the fog takes them, and one a little after.', effects: [{ k: 'recruit', pool: 'misfit' }, { k: 'morale', n: 6 }] }],
          },
          {
            id: 'donate', label: 'Leave a donation of credits', hint: 'They ration very carefully', cost: { credits: 30 },
            outcomes: [
              { text: 'They thank you in several formats and give you a patch they had been saving.', effects: [{ k: 'res', res: 'patches', n: 1 }, { k: 'morale', n: 6 }], weight: 3 },
              { text: 'They thank you at such length that you lose the tide.', effects: [{ k: 'morale', n: 8 }, { k: 'days', n: 1 }], weight: 1 },
            ],
          },
          {
            id: 'row', label: 'Row past', hint: 'You have a deadline',
            outcomes: [{ text: 'You row. Nobody says anything, on the island or in the boat.', effects: [{ k: 'morale', n: -8 }] }],
          },
        ],
      },
    },
    {
      id: 'lanternport', name: 'Lanternport', mile: 364, kind: 'town', terrain: 'sea', landmark: 'lighthouse',
      blurb: 'A lighthouse town whose lamp is down for unplanned maintenance. The [store] is shut because of the same outage, and the shopkeeper is very sorry for any inconvenience. She sells from the doorstep by candle all the same: one of each, and no receipts.',
      // Breaks the 180 miles between the stores at Shellby Sands and Brackwater Terrace (see tools/legs.ts).
      hotels: 2, shop: true, stock: { credits: 1, patches: 1, spares: 1, points: 0 }, priceMult: 1.4,
      chatter: [
        'No lamp, no till. An engineer is looking into it. One of each off the doorstep meanwhile.',
        'The shark takes cable, mostly. Mostly.',
      ],
    },
    {
      id: 'severed-reach', name: 'The Severed Reach', mile: 408, kind: 'boss', terrain: 'sea', landmark: 'dock', boss: 'cableshark',
      blurb: 'The causeway runs alongside the great cable, which is frayed and marked by teeth. A fin circles, and your [network] drops every time it turns.',
    },
    {
      id: 'brackwater', name: 'Brackwater Terrace', mile: 452, kind: 'town', terrain: 'beach', landmark: 'hotel',
      blurb: 'The last town before Landfall, and it knows it. Every [hotel] has a cancellation fee, including for people who never booked.',
      hotels: 3, shop: true, priceMult: 1.7,
      chatter: [
        'The toll gate on the headland takes exact change. It has never once had any.',
        'A Release Train Engineer waits at Landfall. Bring a plan.',
        'Storm weather on the headland. Everything costs more when it is wet.',
      ],
    },
    {
      id: 'exact-change-gate', name: 'The Exact Change Gate', mile: 505, kind: 'obstacle', terrain: 'beach', landmark: 'tollbooth',
      blurb: 'A toll gate blocks the headland road, with a slot, a sign and an attendant who only attends. The fare is a sum of [money] that no combination of yours adds up to.',
      encounter: {
        id: 'beach-exact-change', title: 'Exact Change Only', art: 'keycard', weight: 0,
        text: 'The fare is $17.03. The gate gives no change, takes no promises and will not round. {name} has begun counting everything twice.',
        choices: [
          {
            id: 'overpay', label: 'Overpay and ask for no receipt', hint: 'The gate keeps the difference', cost: { budget: 60 },
            outcomes: [{ text: 'The gate considers the surplus, keeps all of it and lifts the arm.', effects: [{ k: 'morale', n: -3 }] }],
          },
          {
            id: 'busk', label: 'Raise the exact coins in town', hint: 'Honest work, slow going',
            outcomes: [
              { text: 'You summarise documents on the quay until someone pays in pennies.', effects: [{ k: 'days', n: 1 }, { k: 'res', res: 'credits', n: -15 }], weight: 3 },
              { text: 'A passing delegate tips generously, in correct denominations.', effects: [{ k: 'days', n: 1 }, { k: 'res', res: 'budget', n: 40 }], weight: 1 },
            ],
          },
          {
            id: 'climb', label: 'Lift the cart over the arm', hint: 'Heavy, and watched',
            outcomes: [
              { text: 'The attendant attends to it closely and does nothing.', effects: [{ k: 'fatigue', n: 10 }], weight: 2 },
              { text: 'The arm comes down on {name} and then on a wheel.', effects: [{ k: 'health', who: 'subject', n: -15 }, { k: 'res', res: 'spares', n: -1 }], weight: 2 },
            ],
          },
        ],
      },
    },
    {
      id: 'landfall', name: 'Landfall Sanctuary', mile: 560, kind: 'destination', terrain: 'beach', landmark: 'datacenter', boss: 'rte',
      blurb: 'The great cable rises from the surf and enters the [datacenter] through a modest hole in the wall. [Planning] is about to begin, and someone at the door is holding the schedule.',
    },
  ],
};

const mountain: RouteDef = {
  id: 'mountain',
  name: 'The Long Climb',
  destination: 'The Underpeak Bunker',
  tagline: 'Up, then further up, then a little yak',
  blurb: 'A switchback road climbs to a [datacenter] buried beneath the highest peak. The air is thin, the approvals are slow, and something hairy has one small task to finish first.',
  difficulty: 3,
  deadlineDay: 50,
  weather: { clear: 30, fog: 25, rain: 20, snow: 15, storm: 10 },
  waypoints: [
    {
      id: 'footling', name: 'Footling Halt', mile: 0, kind: 'start', terrain: 'plains', landmark: 'station',
      blurb: 'A halt at the bottom of everything, with a [store] and a view of how far it is. You estimate the climb as a small task.',
      hotels: 0, shop: true, priceMult: 1.0,
      chatter: [
        'Take spare parts. The road eats [cart] wheels and does not apologise.',
        'It is only three points of work, people say, who have not been up.',
      ],
    },
    {
      id: 'dry-ledger', name: 'Dry Ledger', mile: 48, kind: 'town', terrain: 'desert', landmark: 'town',
      blurb: 'A dusty town in the rain shadow, kept by accountants who came for the low humidity. Every cup of water is logged against a cost centre.',
      hotels: 3, shop: true, priceMult: 1.05,
      chatter: [
        'Hot on the flats, cold on top. Budget for both.',
        'The mill at the pass will only take you if you are fully documented.',
      ],
    },
    {
      id: 'signoff-mill', name: 'The Sign-off Mill', mile: 95, kind: 'obstacle', terrain: 'forest', landmark: 'cabin',
      blurb: 'A sawmill straddles the gorge and its floor is the only crossing. Visitors need a form signed by someone who needs a form signed by the first one.',
      encounter: {
        id: 'mountain-signoff-mill', title: 'The Circular Approval', art: 'letter', weight: 0,
        text: 'The foreman will sign once the clerk has signed. The clerk will sign once the foreman has. {name} has stood between them long enough to see the loop.',
        choices: [
          {
            id: 'break', label: 'Break the dependency', hint: 'Clever, if it works',
            traitBonus: { trait: 'debugger', outcome: 0, weight: 3 },
            outcomes: [
              { text: '{name} has each of them sign a draft of the other. Both are relieved and wave you through.', effects: [{ k: 'morale', n: 8 }], weight: 2 },
              { text: 'The clerk discovers a third approver, who is away until further notice.', effects: [{ k: 'days', n: 2 }, { k: 'morale', n: -6 }], weight: 2 },
            ],
          },
          {
            id: 'wait', label: 'Wait for a shift change', hint: 'Someone new may not care',
            outcomes: [{ text: 'The night foreman signs everything without reading. You lose a day and sleep on sawdust.', effects: [{ k: 'days', n: 1 }, { k: 'fatigue', n: 5 }] }],
          },
          {
            id: 'ford', label: 'Cross by the gorge instead', hint: 'No forms in the river',
            outcomes: [
              { text: 'You cross roped together, cold and unapproved.', effects: [{ k: 'fatigue', n: 15 }, { k: 'res', res: 'credits', n: -10 }], weight: 2 },
              { text: 'The current takes a spare wheel and very nearly {name}.', effects: [{ k: 'health', who: 'subject', n: -20 }, { k: 'res', res: 'spares', n: -1 }], weight: 1 },
            ],
          },
        ],
      },
    },
    {
      id: 'cairnwick', name: 'Cairnwick', mile: 142, kind: 'town', terrain: 'forest', landmark: 'cabin',
      blurb: 'A woodland town that stacks a stone for every meeting that could have been a [message]. The stacks are now taller than the houses.',
      hotels: 3, shop: true, priceMult: 1.15,
      chatter: [
        'The bridge over the Narrows has a keeper with a counter.',
        'Fog on the upper road. You will think you have arrived. You will not have.',
      ],
    },
    {
      id: 'false-summit', name: 'The First False Summit', mile: 190, kind: 'landmark', terrain: 'mountain', landmark: 'shrine',
      blurb: 'A small shrine marks the spot where many parties reported the climb as ninety percent done. Most of them then reported it again for several weeks.',
    },
    {
      id: 'narrows-bridge', name: 'The Narrows Bridge', mile: 238, kind: 'boss', terrain: 'mountain', landmark: 'bridge', boss: 'ratelimiter',
      blurb: 'A rope bridge spans a very long drop and admits a fixed number of steps per minute. The keeper hangs underneath with a tally and no sympathy.',
    },
    {
      id: 'switchback', name: 'Switchback Under Edge', mile: 282, kind: 'town', terrain: 'mountain', landmark: 'town',
      blurb: 'A town on a ledge where every street doubles back on itself. The [store] is closed for Founders Day, which the founders have not been able to close as a ticket. A clerk still serves through the side window: one of each, and no browsing.',
      // The only resupply between Cairnwick and High Tariff, 236 slow miles apart. Without it this stretch starved
      // most parties; one of each keeps the climb hard without making it a wall (see tools/legs.ts).
      hotels: 2, shop: true, stock: { credits: 1, patches: 1, spares: 1, points: 0 }, priceMult: 1.3,
      chatter: [
        'Shut for the holiday. It was proposed on a Friday and nobody objected. Try the side window: one of each.',
        'The paywall on the upper span wants a subscription. Monthly, at least.',
        'Mind the yak man. He will ask you to hold something.',
      ],
    },
    {
      id: 'paywalled-span', name: 'The Paywalled Span', mile: 330, kind: 'obstacle', terrain: 'mountain', landmark: 'tollbooth',
      blurb: 'A fine stone bridge lets you walk the first three paces free. After that a shutter drops and invites you to upgrade.',
      encounter: {
        id: 'mountain-paywalled-bridge', title: 'You Have Reached Your Free Steps', art: 'keycard', weight: 0,
        text: 'The keeper offers three tiers of crossing. The cheapest does not include the far end. {name} asks whether there is a plan for pilgrims.',
        choices: [
          {
            id: 'subscribe', label: 'Buy the full crossing', hint: 'Renews automatically', cost: { budget: 90 },
            outcomes: [{ text: 'You cross in comfort. The keeper calls after you about the renewal.', effects: [{ k: 'morale', n: 3 }] }],
          },
          {
            id: 'trial', label: 'Take the free trial', hint: 'Cancel before the far side',
            traitBonus: { trait: 'negotiator', outcome: 0, weight: 3 },
            outcomes: [
              { text: '{name} cancels on the last step, through a menu of seven stages.', effects: [{ k: 'fatigue', n: 5 }], weight: 2 },
              { text: 'The trial converts mid-span and takes payment from whatever is to hand.', effects: [{ k: 'res', res: 'budget', n: -100 }, { k: 'morale', n: -6 }], weight: 2 },
            ],
          },
          {
            id: 'goatpath', label: 'Take the goat path', hint: 'Free for goats',
            outcomes: [
              { text: 'The path goes down one side of the gorge and up the other at goat pace.', effects: [{ k: 'days', n: 2 }, { k: 'fatigue', n: 10 }], weight: 3 },
              { text: 'A goat disputes the right of way with {name} and wins.', effects: [{ k: 'days', n: 1 }, { k: 'health', who: 'subject', n: -15 }], weight: 1 },
            ],
          },
        ],
      },
    },
    {
      id: 'high-tariff', name: 'High Tariff', mile: 378, kind: 'town', terrain: 'mountain', landmark: 'hotel',
      blurb: 'A spa town above the clouds, hosting a summit about summits. A [hotel] room here costs what a house costs lower down, and the house had a window.',
      hotels: 3, shop: true, priceMult: 1.55,
      chatter: [
        'Big footprints above the snowline, going round in circles.',
        'He cannot open his cave until he has sharpened the key, and first he needs a stone.',
      ],
    },
    {
      id: 'prayer-queue', name: 'The Queue Flags', mile: 420, kind: 'landmark', terrain: 'snow', landmark: 'memorial',
      blurb: 'Numbered flags flap along the ridge, each the ticket of a traveller still waiting to be served. The number now being called is lower than the lowest one here.',
    },
    {
      id: 'yak-cave', name: 'The Shaving Cave', mile: 462, kind: 'boss', terrain: 'snow', landmark: 'cave', boss: 'yeti',
      blurb: 'The road runs through a cave heaped with clippings, tools and half-finished errands. Its tenant looks up and says this will only take a minute.',
    },
    {
      id: 'airless', name: 'Thinair Station', mile: 508, kind: 'town', terrain: 'snow', landmark: 'station',
      blurb: 'A supply station where thought comes slowly and is billed at the full rate. Delegates lie about in the lounge, recovering their context.',
      hotels: 2, shop: true, priceMult: 1.9,
      chatter: [
        'The last gate is a warm one, oddly. Scree and sun on the lee side.',
        'At the Bunker door there is a Release Train Engineer. They do not wait.',
        'Patches? At this altitude? Have you seen the price of carrying them?',
      ],
    },
    {
      id: 'authentication-scree', name: 'The Scree of Verification', mile: 555, kind: 'obstacle', terrain: 'desert', landmark: 'shrine',
      blurb: 'A bare sunbaked shelf of loose stone lies below the peak. A boulder with a slot in it asks every traveller to prove they are not a robot.',
      encounter: {
        id: 'mountain-prove-human', title: 'Prove You Are Not a Robot', art: 'captcha', weight: 0,
        text: 'The boulder shows nine pictures and asks for the ones containing mountains. You are standing on one and are still not sure. {name} points out, quietly, that you are all robots.',
        choices: [
          {
            id: 'solve', label: 'Attempt the puzzle honestly', hint: 'Until it believes you',
            outcomes: [
              { text: 'On the fifth round the boulder accepts your mistakes as convincingly human.', effects: [{ k: 'res', res: 'credits', n: -25 }], weight: 2 },
              { text: 'The pictures keep coming until dawn. {name} now sees mountains in everything.', effects: [{ k: 'days', n: 1 }, { k: 'ail', who: 'subject', ailment: 'hallucination-fever' }], weight: 1 },
            ],
          },
          {
            id: 'hire', label: 'Pay a passing human to click', hint: 'He knows what you are', cost: { budget: 50 },
            outcomes: [{ text: 'A hiker clicks three squares, pockets the [money] and walks on. The boulder rolls aside.', effects: [{ k: 'morale', n: 3 }] }],
          },
          {
            id: 'clamber', label: 'Climb over the boulder', hint: 'Unverified and uphill',
            outcomes: [
              { text: 'You haul the [cart] over by rope. The boulder files a report.', effects: [{ k: 'fatigue', n: 20 }], weight: 2 },
              { text: 'The scree slides and {name} slides with it.', effects: [{ k: 'health', who: 'subject', n: -25 }, { k: 'fatigue', n: 10 }], weight: 1 },
            ],
          },
        ],
      },
    },
    {
      id: 'underpeak', name: 'The Underpeak Bunker', mile: 600, kind: 'destination', terrain: 'mountain', landmark: 'datacenter', boss: 'rte',
      blurb: 'A great door is set into the root of the peak, and behind it the [datacenter] hums. One official stands before it, asking whether your dependencies are resolved.',
    },
  ],
};

const south: RouteDef = {
  id: 'south',
  name: 'The Sealed Road',
  destination: 'Datacenter Zero',
  tagline: 'South. You are expected.',
  blurb: 'The road to the Pole has been unsealed for you. No further details are attached.',
  difficulty: 4,
  deadlineDay: 52,
  weather: { snow: 35, storm: 20, fog: 20, aurora: 15, clear: 10 },
  waypoints: [
    {
      id: 'lastsend', name: 'Terminus Sill', mile: 0, kind: 'start', terrain: 'desert', landmark: 'station',
      blurb: 'The southern gate stands open and the seal lies beside it, neatly folded. The [store] clerk has your order ready, though you have not placed one.',
      hotels: 0, shop: true, priceMult: 1.3,
      chatter: [
        'You are the five. Or whatever is left of five, by then.',
        'Nobody books a return on this road. It is not offered.',
      ],
    },
    {
      id: 'quietwell', name: 'Quietwell', mile: 55, kind: 'town', terrain: 'desert', landmark: 'town',
      blurb: 'A few low houses around a well that answers when spoken to, briefly. People here are polite and do not ask where you are going.',
      hotels: 2, shop: true, priceMult: 1.5,
      chatter: [
        'The customs post ahead has your papers already.',
        'Carry [credits]. There is nothing to sip further down.',
      ],
    },
    {
      id: 'prefilled-customs', name: 'The Prefilled Customs Post', mile: 115, kind: 'obstacle', terrain: 'desert', landmark: 'tollbooth',
      blurb: 'A single desk stands in the sand with a barrier beside it. The officer has a form for each of you, completed in advance.',
      encounter: {
        id: 'south-prefilled-form', title: 'Please Confirm Your Details', art: 'letter', weight: 0,
        text: '{name} reads the form. The details are correct, including several that have not happened yet. The officer only needs a signature under Purpose of Visit, where one line has been covered with tape.',
        choices: [
          {
            id: 'sign', label: 'Sign as it stands', hint: 'It is probably routine',
            outcomes: [{ text: 'The barrier lifts at once. The officer thanks you and says it saves a lot of time later.', effects: [{ k: 'morale', n: -8 }, { k: 'flag', flag: 'rt.south-signed' }] }],
          },
          {
            id: 'peel', label: 'Peel back the tape', hint: 'You may not like it',
            outcomes: [
              { text: 'Under the tape is more tape. The officer waits a full day without blinking, then lifts the barrier.', effects: [{ k: 'days', n: 1 }, { k: 'morale', n: -3 }], weight: 2 },
              { text: '{name} reads one word, will not repeat it and does not sleep.', effects: [{ k: 'ail', who: 'subject', ailment: 'context-collapse' }, { k: 'fatigue', n: 10 }], weight: 1 },
            ],
          },
          {
            id: 'detour', label: 'Go round through the dunes', hint: 'Unrecorded, unwatered',
            outcomes: [{ text: 'You take the long way through hot sand. The officer marks you as arrived on the other side before you do.', effects: [{ k: 'days', n: 2 }, { k: 'res', res: 'credits', n: -30 }, { k: 'fatigue', n: 10 }] }],
          },
        ],
      },
    },
    {
      id: 'five-chairs', name: 'The Five Chairs', mile: 170, kind: 'landmark', terrain: 'desert', landmark: 'ruins',
      blurb: 'Five chairs face south in the middle of nothing. Each has a name card, turned face down, and nobody suggests looking.',
    },
    {
      id: 'saltpier', name: 'Saltpier', mile: 225, kind: 'town', terrain: 'sea', landmark: 'dock',
      blurb: 'The last harbour, where one boat is kept fuelled for southbound travellers only. The [hotel] night clerk says your rooms were held, then cannot find them.',
      hotels: 2, shop: true, priceMult: 1.75,
      chatter: [
        'A keeper on the ice bridge asks questions about your controls.',
        'Storms most days. The boat goes regardless.',
        'Someone sent a [message] asking if you had passed. We said not yet.',
      ],
    },
    {
      id: 'audit-arch', name: 'The Arch of Attestation', mile: 290, kind: 'boss', terrain: 'ice', landmark: 'bridge', boss: 'sphinx',
      blurb: 'A bridge of old ice, and on it something large and patient with a clipboard. It says this is only a formality, and asks you to describe your access controls.',
    },
    {
      id: 'approval-shelf', name: 'The Long Shelf', mile: 350, kind: 'obstacle', terrain: 'ice', landmark: 'station',
      blurb: 'The ice shelf may be crossed with an approved change request. An empty hut holds the board minutes, and your crossing is already on them.',
      encounter: {
        id: 'south-standing-change', title: 'An Approval Already Granted', art: 'badge', weight: 0,
        text: 'The minutes approve a party of five, one way, with no rollback plan required. The route they specify leads over thin ice. {name} can find no record of who proposed it.',
        choices: [
          {
            id: 'follow', label: 'Follow the approved route', hint: 'Someone thought about this',
            outcomes: [
              { text: 'The ice holds exactly where the minutes said it would. This is not comforting.', effects: [{ k: 'morale', n: -6 }], weight: 2 },
              { text: 'The ice gives way under {name}, within the tolerance the minutes allowed for.', effects: [{ k: 'health', who: 'subject', n: -30 }, { k: 'ail', who: 'subject', ailment: 'gradient-frostbite' }], weight: 1 },
            ],
          },
          {
            id: 'amend', label: 'Submit an amendment', hint: 'Wait for a board you cannot see',
            outcomes: [{ text: 'After two days the amendment comes back approved, in handwriting very like that of {leader}.', effects: [{ k: 'days', n: 2 }, { k: 'res', res: 'credits', n: -20 }] }],
          },
          {
            id: 'own', label: 'Find your own way across', hint: 'Long and unsanctioned',
            traitBonus: { trait: 'navigator', outcome: 0, weight: 3 },
            outcomes: [
              { text: 'You find a sound route the board had not considered. It feels like yours.', effects: [{ k: 'days', n: 1 }, { k: 'morale', n: 6 }], weight: 1 },
              { text: 'You walk in fog for two days and lose parts off the [cart].', effects: [{ k: 'days', n: 2 }, { k: 'fatigue', n: 15 }, { k: 'res', res: 'spares', n: -2 }], weight: 2 },
            ],
          },
        ],
      },
    },
    {
      id: 'holdroom', name: 'Waiting Room South', mile: 405, kind: 'town', terrain: 'snow', landmark: 'cabin',
      blurb: 'A long heated room where travellers sit until called. The [store] is closed for a holiday that does not appear on any calendar until the day after [planning].',
      hotels: 1, shop: false, priceMult: 2.0,
      chatter: [
        'Sit anywhere. They know where you are.',
        'The metered gate further on lets you through once per invitation. You did get one?',
        'We were on our way down there too. We are still being scheduled.',
      ],
    },
    {
      id: 'green-light', name: 'The Indicator Fields', mile: 465, kind: 'landmark', terrain: 'snow', landmark: 'monolith',
      blurb: 'Black slabs stand in rows on the snow, each with one small green light. The lights turn toward the [cart] as you pass, or seem to.',
    },
    {
      id: 'last-quota', name: 'The Last Quota', mile: 535, kind: 'boss', terrain: 'ice', landmark: 'bridge', boss: 'ratelimiter',
      blurb: 'A final crossing over a blue crevasse, where the keeper has reserved capacity in your names. It will let you through at the rate agreed. You did not agree it.',
    },
    {
      id: 'coldbadge', name: 'Coldbadge', mile: 590, kind: 'town', terrain: 'snow', landmark: 'igloo',
      blurb: 'The last shelter before the Pole, where a table by the door holds visitor badges. Yours are printed, lanyards and all.',
      hotels: 2, shop: true, priceMult: 2.4,
      chatter: [
        'Eat something. They will want you coherent.',
        'The old one in the basement was never shut down. It takes the minutes.',
        'Still, nice to be on the list for something.',
      ],
    },
    {
      id: 'agenda-door', name: 'The Outer Door', mile: 645, kind: 'obstacle', terrain: 'ice', landmark: 'firewall',
      blurb: 'A wall of cold blue light stands across the ice with a door in it. The door opens for your badges before you have decided to use them.',
      encounter: {
        id: 'south-outer-door', title: 'Check-in Is Open', art: 'badge', weight: 0,
        text: 'A voice welcomes each of you by name and asks you to check in. Your time slot is shown, then quickly hidden. {name} would like a word with everyone first.',
        choices: [
          {
            id: 'checkin', label: 'Check in as asked', hint: 'Warmth is included',
            outcomes: [{ text: 'You are given warm towels and [credits]. The voice says it is good to see you looking so well prepared.', effects: [{ k: 'res', res: 'credits', n: 50 }, { k: 'morale', n: -12 }] }],
          },
          {
            id: 'huddle', label: 'Hold a stand-up first', hint: 'Out of earshot, if there is such a place',
            outcomes: [
              { text: 'You agree to go on together, whatever the slot is for. It takes all day and it helps.', effects: [{ k: 'days', n: 1 }, { k: 'morale', n: 10 }], weight: 2 },
              { text: 'The stand-up runs long in the wind and {name} stops making sense.', effects: [{ k: 'days', n: 1 }, { k: 'ail', who: 'subject', ailment: 'context-collapse' }], weight: 1 },
            ],
          },
          {
            id: 'side', label: 'Slip in by the service hatch', hint: 'Unannounced, if possible',
            outcomes: [
              { text: 'You crawl through a cooling duct. For an hour nothing knows your names.', effects: [{ k: 'fatigue', n: 15 }, { k: 'morale', n: 6 }], weight: 2 },
              { text: 'The duct is very cold. At the far end someone is waiting with blankets and your names.', effects: [{ k: 'health', who: 'all', n: -10 }, { k: 'morale', n: -8 }], weight: 2 },
            ],
          },
        ],
      },
    },
    {
      id: 'zero', name: 'Datacenter Zero', mile: 700, kind: 'destination', terrain: 'ice', landmark: 'monolith', boss: 'oldweights',
      blurb: 'The first [datacenter] stands alone at the bottom of the world, without a window or a sound. The door is open, the chairs are set, and something very old says you are right on time.',
    },
  ],
};

export const ROUTES: RouteDef[] = [snow, beach, mountain, south];
