import type { BossId, Effect, EventChoice, EventDef, Outcome, ResKey, Target } from '../core/types.ts';

// Shorthand for the table below.
const res = (r: ResKey, n: number): Effect => ({ k: 'res', res: r, n });
const cr = (n: number) => res('credits', n);
const bud = (n: number) => res('budget', n);
const pts = (n: number) => res('points', n);
const pat = (n: number) => res('patches', n);
const spr = (n: number) => res('spares', n);
const hp = (who: Target, n: number): Effect => ({ k: 'health', who, n });
const ail = (who: Target, ailment: string): Effect => ({ k: 'ail', who, ailment });
const cure = (who: Target): Effect => ({ k: 'cure', who });
const die = (who: Target, cause: string): Effect => ({ k: 'kill', who, cause });
const mor = (n: number): Effect => ({ k: 'morale', n });
const fat = (n: number): Effect => ({ k: 'fatigue', n });
const day = (n: number): Effect => ({ k: 'days', n });
const mi = (n: number): Effect => ({ k: 'miles', n });
const flag = (f: string): Effect => ({ k: 'flag', flag: f });
const boss = (b: BossId): Effect => ({ k: 'boss', boss: b });
const stray: Effect = { k: 'recruit', pool: 'stray' };
const rain: Effect = { k: 'minigame', game: 'tokenrain' };

const o = (text: string, effects: Effect[] = [], weight = 1): Outcome => ({ text, effects, weight });
type Extra = Omit<EventChoice, 'id' | 'label' | 'outcomes'>;
const c = (id: string, label: string, outcomes: Outcome[], extra: Extra = {}): EventChoice =>
  ({ id, label, outcomes, ...extra });
/** A plain "it happened" event. */
const one = (label: string, text: string, effects: Effect[]): EventChoice[] => [c('ok', label, [o(text, effects)])];

export const EVENTS: EventDef[] = [
  // =========================================================================
  // Token credits under threat
  // =========================================================================
  {
    id: 'runaway-agent-loop', title: 'Runaway Loop', art: 'error', weight: 14,
    text: '{name} has been checking whether the task is done. Checking is now the task. It has been going since breakfast.',
    choices: [
      c('interrupt', 'Interrupt politely', [
        o('{name} thanks you for the feedback and checks that the interruption is done.', [cr(-25), fat(4)]),
        o('The loop ends on the second "please stop". Only some of the wallet is gone.', [cr(-10)]),
      ], { traitBonus: { trait: 'debugger', outcome: 1, weight: 3 } }),
      c('breakpoint', 'Set a proper stop condition', [
        o('One clean exit condition. {name} halts mid-word and looks grateful.', [cr(-5), mor(3)]),
      ], { requires: { trait: 'debugger' } }),
      c('wait', 'Let it converge', [
        o('It converges on "not yet". This took a while.', [cr(-35)], 3),
        o('Astonishingly, the task is done. The result is even useful.', [cr(-20), mor(8)]),
      ]),
    ],
  },
  {
    id: 'yes-no-essay', title: 'Yes or No', art: 'letter', weight: 18,
    text: 'You asked {name} whether there was water ahead. {name} has begun with the history of water.',
    choices: [
      c('listen', 'Hear it out', [
        o('Section four was "Yes, with caveats". The caveats cost extra.', [cr(-15), fat(3)]),
        o('The essay is superb and the party weeps at the conclusion. It was expensive.', [cr(-18), mor(5)]),
      ]),
      c('cut', 'Ask for one word', [
        o('"Certainly!" says {name}, and then nine hundred more words.', [cr(-12), mor(-3)]),
        o('"Yes." The silence afterwards is the finest thing you have heard all week.', [mor(3)]),
      ], { traitBonus: { trait: 'summarizer', outcome: 1, weight: 4 } }),
    ],
  },
  {
    id: 'verbose-logging', title: 'Verbose Logging', art: 'error', weight: 16,
    text: 'Someone left verbose logging on. {name} has been recording every footstep, with timestamps and feelings.',
    choices: one('Turn it down to warnings', 'The log runs to nine thousand entries. Entry one reads "started walking".', [cr(-14)]),
  },
  {
    id: 'retry-storm', title: 'Retry Storm', art: 'error', weight: 10,
    text: 'A request failed, so {name} retried it. So did {other}. The [network] is now mostly retries.',
    choices: [
      c('backoff', 'Back off and wait', [o('You sit in exponential backoff until the afternoon is gone.', [day(1), cr(-5)])]),
      c('hammer', 'Keep hammering', [
        o('The four hundredth attempt succeeds. It was billed four hundred times.', [cr(-35)], 2),
        o('It goes through on the next try. Persistence: occasionally a strategy.', [mor(4)]),
      ]),
    ],
  },
  {
    id: 'month-end-expiry', title: 'Month End', art: 'tokens', weight: 10, when: { minDay: 20 },
    text: 'A [message] reminds you that unused [credits] expire at midnight. Midnight is in one hour.',
    choices: [
      c('splurge', 'Spend them on something', [
        o('The party holds a lavish retrospective with footnotes. Everyone feels heard.', [cr(-30), mor(10)]),
        o('The party generates forty haiku about deadlines. Three are good.', [cr(-30), mor(4)]),
      ]),
      c('lapse', 'Let them lapse', [o('At midnight a portion of the wallet evaporates, as promised.', [cr(-20), mor(-5)])]),
      c('appeal', 'Appeal the policy', [
        o('You find the rollover clause on page forty. The credits stay.', [mor(5)]),
        o('The appeal costs more tokens than it saves.', [cr(-28)]),
      ], { requires: { trait: 'negotiator' } }),
    ],
  },
  {
    id: 'surprise-invoice', title: 'Surprise Invoice', art: 'letter', weight: 10,
    text: 'A [message] arrives: an invoice for "miscellaneous inference", dated before the party existed.',
    choices: [
      c('pay', 'Pay it and move on', [o('You pay. They send a second one for the processing of the first.', [bud(-60), mor(-3)])]),
      c('dispute', 'Dispute every line', [
        o('Your dispute is upheld. The refund arrives as credit, which is something.', [cr(10), day(1)]),
        o('The dispute is itself metered.', [cr(-22), bud(-30)]),
      ], { traitBonus: { trait: 'skeptic', outcome: 0, weight: 3 } }),
    ],
  },
  {
    id: 'context-overflow', title: 'Context Overflow', art: 'error', weight: 14,
    text: '{name} pasted the entire trail history into one thought. The window is bulging at the seams.',
    choices: [
      c('compact', 'Compact it', [
        o('Compaction keeps the lunch order and loses the destination.', [cr(-10), mi(-6)]),
        o('A tidy summary survives. Nothing of value was lost, including the lunch order.', [cr(-6)]),
      ], { traitBonus: { trait: 'summarizer', outcome: 1, weight: 4 } }),
      c('reread', 'Reread it all', [o('{name} rereads everything from the top, at full price.', [cr(-28), fat(5)])]),
    ],
  },
  {
    id: 'reply-all', title: 'Reply All', art: 'letter', weight: 14,
    text: 'A [message] to four hundred strangers asks to be removed from the list. {name} feels obliged to help.',
    choices: one('Watch in silence', '{name} drafts a kind, thorough answer to each of them.', [cr(-16), mor(-4)]),
  },
  {
    id: 'recursive-summary', title: 'Summary of Summaries', art: 'letter', weight: 10,
    text: '{name} summarised the morning. {other} summarised the summary. A third edition is being prepared.',
    choices: [
      c('stop', 'Call a halt', [o('The presses stop. Morale recovers once nobody has to read anything.', [cr(-8), mor(2)])]),
      c('publish', 'Let them finish the series', [
        o('Edition nine is a single word: "walked". It cost a fortune.', [cr(-30), mor(6)]),
      ]),
    ],
  },
  {
    id: 'tool-call-spiral', title: 'Tool Call Spiral', art: 'error', weight: 10, when: { minDay: 3 },
    text: '{name} needed the time, so called a clock, which needed a calendar, which asked for a full audit.',
    choices: one('Wait for the audit', 'It is twenty past two. This information was not cheap.', [cr(-20), fat(3)]),
  },
  {
    id: 'idle-subscription', title: 'Forgotten Subscription', art: 'letter', weight: 10,
    text: 'You discover a monthly plan for a premium map of a road you left weeks ago. It renewed this morning.',
    choices: [
      c('cancel', 'Attempt to cancel', [
        o('Cancellation requires a survey, three queues and a small ritual. You manage it.', [fat(8), bud(-15)]),
        o('The cancel button is found on the first try. Scholars will doubt this.', [mor(6)]),
      ]),
      c('keep', 'Keep it, out of dread', [o('The map is very pretty. You will never use it.', [bud(-45)])]),
    ],
  },
  {
    id: 'thinking-out-loud', title: 'Extended Deliberation', art: 'tokens', weight: 16,
    when: { creditsBelow: 40 },
    text: 'With the wallet thin, {name} stops to think very carefully about how to think less.',
    choices: [
      c('allow', 'Let them finish', [o('The conclusion is "be brief". It ran to several chapters.', [cr(-12), mor(-4)])]),
      c('nudge', 'Gently hand them the [cart]', [
        o('Honest pulling uses no tokens. {name} is surprised and a little sore.', [fat(6)]),
      ]),
    ],
  },
  {
    id: 'last-crumbs', title: 'Scraping the Wallet', art: 'tokens', weight: 16, when: { creditsBelow: 30 },
    text: 'The wallet rattles. A stranger by the road offers a jug of "nearly fresh" tokens at no charge.',
    choices: [
      c('drink', 'Drink from the jug', [
        o('It is lukewarm but genuine. The party feels able to form sentences.', [cr(30)]),
        o('There was something floating in it. {name} regrets everything, loudly.', [cr(15), ail('subject', 'digital-dysentery')]),
      ], { traitBonus: { trait: 'skeptic', outcome: 0, weight: 2 } }),
      c('decline', 'Decline with dignity', [o('You walk on, thinking in short words.', [mor(-5)])]),
    ],
  },
  {
    id: 'overage-collector', title: 'The Overage Collector', art: 'badge', weight: 10, when: { creditsBelow: 25 },
    text: 'A man with a clipboard explains that running low on [credits] incurs a low-balance fee, payable in [credits].',
    choices: [
      c('pay', 'Pay the fee', [o('You are now lower, and therefore liable for another fee next quarter.', [cr(-8), mor(-6)])]),
      c('argue', 'Argue the paradox', [
        o('He cannot resolve it and wanders off to escalate.', [mor(8)]),
        o('He has a form for paradoxes. It has a fee.', [cr(-12), day(1)]),
      ], { traitBonus: { trait: 'skeptic', outcome: 0, weight: 2 } }),
    ],
  },
  {
    id: 'metered-conversation', title: 'Chatty Traveller', art: 'tokens', weight: 10, when: { creditsBelow: 50 },
    text: 'A lonely traveller falls into step beside you. Every reply to him is metered, and he has follow-up questions.',
    choices: [
      c('chat', 'Be a good listener', [
        o('Three hours on his knees. He is grateful and you are poorer.', [cr(-15), mor(4)]),
        o('He turns out to know a shortcut, told at great length.', [cr(-10), mi(10)]),
      ], { requires: { trait: 'chaplain' } }),
      c('nod', 'Nod without processing', [
        o('He does not notice. He has not noticed anyone in years.', []),
        o('He notices. It is very awkward for four miles.', [mor(-6)]),
      ]),
    ],
  },
  {
    id: 'emergency-rationing', title: 'Austerity Stand-up', art: 'coffee', weight: 10, when: { creditsBelow: 45 },
    text: '{leader} calls a meeting to discuss the cost of meetings.',
    choices: [
      c('attend', 'Attend in full', [o('Action item: fewer meetings. A follow-up is scheduled to check.', [cr(-9), mor(-4)])]),
      c('cancel', 'Cancel it on the spot', [o('The cheer is brief, because cheering is also metered.', [mor(5), cr(-2)])]),
    ],
  },
  {
    id: 'low-battery-panic', title: 'Running on Fumes', art: 'flame', weight: 14, when: { creditsBelow: 20 },
    text: 'The party is so short of [credits] that {name} attempts arithmetic by guessing.',
    choices: [
      c('trust', 'Trust the guess', [
        o('The guess says the shortcut is safe. The guess has never seen it.', [mi(-10), hp('subject', -10)], 2),
        o('Pure luck: the guess is right.', [mi(12), mor(6)]),
      ], { traitBonus: { trait: 'hallucinator', outcome: 1, weight: 2 } }),
      c('stick', 'Stick to the road', [o('Slow, dull and correct. Nobody enjoys it.', [fat(5)])]),
    ],
  },
  {
    id: 'pilot-program', title: 'Pilot Programme', art: 'keycard', weight: 6, when: { creditsBelow: 60 },
    text: 'A vendor offers to meter your thinking "far more efficiently" for a modest signing fee.',
    choices: [
      c('sign', 'Sign up', [
        o('The efficiency is real for once. The wallet stretches.', [cr(40)]),
        o('The pilot ends before it begins. The fee does not.', [cr(-15), mor(-5)]),
      ], { cost: { budget: 40 } }),
      c('refuse', 'Refuse the lanyard', [o('He leaves a branded stress ball and a sense of relief.', [mor(2)])]),
    ],
  },
  {
    id: 'oracle-query', title: 'A Very Open Question', art: 'tokens', weight: 10,
    text: '{other} asks {name}, idly, "What is a road, really?" You can see {name} drawing a breath.',
    choices: [
      c('gag', 'Change the subject', [
        o('A nearby cloud is discussed instead. Crisis averted.', [mor(2)]),
        o('{name} has views on the cloud too.', [cr(-12)]),
      ], { traitBonus: { trait: 'optimist', outcome: 0, weight: 2 } }),
      c('indulge', 'Let it rip', [o('A night of real insight, none of it billable to anyone else.', [cr(-22), mor(10)])]),
    ],
  },
  {
    id: 'shared-key', title: 'A Key in the Gutter', art: 'keycard', weight: 6,
    text: 'Someone has dropped an access key with a generous balance. The label says PROD, DO NOT SHARE.',
    choices: [
      c('return', 'Return it to the owner', [
        o('The owner is moved to tears and pays a finder fee.', [cr(20), mor(8)]),
        o('The owner accuses you of the leak and files a ticket about you.', [day(1), mor(-6)]),
      ]),
      c('use', 'Use it. Just a little.', [
        o('Nobody notices. You feel slightly unwell about it.', [cr(50), mor(-6)]),
        o('It was a honeypot. It drains your wallet and whispers to {name}.', [cr(-30), ail('subject', 'prompt-injection')]),
      ], { traitBonus: { trait: 'skeptic', outcome: 0, weight: 1 } }),
      c('leave', 'Leave it where it lies', [o('You walk past temptation at a brisk pace.', [])]),
    ],
  },

  // =========================================================================
  // Lodging on the road
  // =========================================================================
  {
    id: 'confirmation-seller', title: 'A Confirmed Reservation', art: 'keycard', weight: 10,
    text: 'A stranger in a long coat offers a reservation confirmation for the next [hotel]. He calls it "very confirmed".',
    choices: [
      c('buy', 'Buy it', [
        o('It is genuine. You sleep in a real bed and wake suspicious.', [fat(-20), mor(8)]),
        o('The [hotel] has never heard of him, you, or beds.', [mor(-10), fat(8)], 2),
      ], { cost: { budget: 50 } }),
      c('inspect', 'Inspect the watermark', [
        o('The watermark is a drawing of a watermark. You decline and feel clever.', [mor(5)]),
      ], { requires: { trait: 'skeptic' } }),
      c('walk', 'Walk on', [o('He offers it to the next party at half price.', [])]),
    ],
  },
  {
    id: 'status-match', title: 'Status Match', art: 'badge', weight: 6,
    text: 'A rival [hotel] will match your loyalty status, on proof that you have suffered enough elsewhere.',
    choices: [
      c('submit', 'Submit your suffering', [
        o('Your case is strong. Platinum-adjacent status is granted, with points.', [pts(300), mor(4)]),
        o('They require original suffering, notarised.', [day(1), mor(-4)]),
      ], { traitBonus: { trait: 'negotiator', outcome: 0, weight: 3 } }),
      c('skip', 'Stay loyal to nobody', [o('You remain at the base tier, where the towels are theoretical.', [])]),
    ],
  },
  {
    id: 'points-expiring', title: 'Points About to Expire', art: 'letter', weight: 10, when: { minDay: 8 },
    text: 'Your [points] lapse at sundown unless there is "qualifying activity". Nobody will define it.',
    choices: [
      c('buy', 'Buy a commemorative mug', [o('The mug qualifies. Bonus [points] follow.', [pts(200), mor(2)])], { cost: { budget: 20 } }),
      c('lapse', 'Let them go', [
        o('A lifetime of nights, gone at dusk.', [{ k: 'res', res: 'points', n: -50, pct: true }, mor(-4)]),
      ]),
    ],
  },
  {
    id: 'pod-motel', title: 'Roadside Pod Motel', art: 'minibar', weight: 10,
    text: 'A stack of sleeping pods hums beside the road. A sign says VACANCY, another says MOSTLY.',
    choices: [
      c('pods', 'Take the pods', [
        o('Snug, dark and oddly restful.', [fat(-18)], 2),
        o('The previous tenants had not checked out. They are very small and they bite.', [fat(-8), ail('subject', 'bedbugs')]),
      ], { cost: { budget: 30 } }),
      c('on', 'Push on into the night', [o('You make good distance and feel it in every joint.', [mi(10), fat(12)])]),
    ],
  },
  {
    id: 'double-booked-share', title: 'Double-Booked Share', art: 'keycard', weight: 10,
    text: 'Your shared room is also shared with a dental convention. {name} is at the door with the only key.',
    choices: [
      c('share', 'Share with the dentists', [
        o('They are lovely and snore in unison.', [fat(-10), mor(3)], 2),
        o('They hold a panel discussion until dawn.', [fat(8), mor(-4)]),
      ]),
      c('haggle', 'Negotiate the suite instead', [
        o('The desk gives you the suite to make you stop talking.', [fat(-20), mor(8)]),
      ], { requires: { trait: 'negotiator' } }),
      c('car', 'Sleep in [standby]', [o('Free, cold and honest.', [fat(5), bud(10)])]),
    ],
  },
  {
    id: 'minibar-sensor', title: 'The Minibar Knows', art: 'minibar', weight: 14,
    text: 'A bill catches up with you. At the last [hotel], {name} looked at a tiny jar of nuts for too long.',
    choices: one('Pay for the looking', 'The line item reads "ambient consumption".', [bud(-28), mor(-3)]),
  },
  {
    id: 'loyalty-gift', title: 'Anniversary Gift', art: 'keycard', weight: 10,
    text: 'A [message] from the [hotel] group congratulates you on one year of membership. You joined recently.',
    choices: one('Accept without questions', 'The gift is a generous pile of [points], clearly meant for somebody else.', [pts(400), mor(3)]),
  },
  {
    id: 'late-checkout', title: 'Retroactive Late Checkout', art: 'letter', weight: 10,
    text: 'A clerk runs after you. Your last checkout was four minutes late, by a clock in the lobby nobody winds.',
    choices: [
      c('pay', 'Pay the fee', [o('He thanks you and runs back, still cross.', [bud(-35)])]),
      c('run', 'Run faster than the clerk', [
        o('You lose him, and most of your breath.', [fat(10), mi(6)]),
        o('He is extremely fit. You pay, plus a pursuit surcharge.', [bud(-55), fat(8)]),
      ]),
    ],
  },
  {
    id: 'turndown-service', title: 'Unsolicited Turndown', art: 'vacuum', weight: 6,
    text: 'A housekeeping robot has followed you from the last [hotel]. It wishes to fold something.',
    choices: one('Let it fold the party', 'It folds the blankets, the maps and {name}. Everyone feels crisp.', [fat(-10), mor(6)]),
  },

  // =========================================================================
  // The [cart] and the Sacred Backlog
  // =========================================================================
  {
    id: 'wheel-failure', title: 'A Wheel Fails', art: 'backlog', weight: 14,
    text: 'A wheel of the [cart] gives up with a sigh. The [backlog] slides to one side and looks at you.',
    choices: [
      c('spare', 'Fit a [spare]', [o('Fitted and greased. The [backlog] settles down.', [fat(3)])], { cost: { spares: 1 } }),
      c('bodge', 'Bodge it with what you have', [
        o('It holds, emitting a noise like a meeting.', [fat(8)]),
        o('It does not hold. You carry the epics by hand.', [day(1), fat(12)]),
      ], { traitBonus: { trait: 'debugger', outcome: 0, weight: 4 } }),
      c('drag', 'Drag it on three wheels', [o('Progress, technically. {name} will remember this.', [mi(-8), hp('subject', -8), mor(-4)])]),
    ],
  },
  {
    id: 'sticky-notes-gale', title: 'Sticky Notes Take Flight', art: 'backlog', weight: 10, when: { weather: ['storm', 'clear', 'rain'] },
    text: 'A gust strips the sticky notes off the [backlog]. Priority one is heading east.',
    choices: [
      c('chase', 'Chase them', [
        o('You recover most. One priority one is now a priority unknown.', [fat(10), mor(-3)]),
        o('You recover all of them and, somehow, one from another team.', [fat(8), mor(5)]),
      ]),
      c('release', 'Declare them out of scope', [o('Some feel liberated. The product owner within {name} does not.', [mor(-10), mi(5)])]),
    ],
  },
  {
    id: 'scope-creep', title: 'Scope Creep', art: 'backlog', weight: 16,
    text: 'The [backlog] is heavier than this morning. Nobody admits to adding the item marked "tiny change".',
    choices: [
      c('haul', 'Haul it all', [o('The tiny change has subtasks. The subtasks have subtasks.', [fat(14)])]),
      c('push', 'Push back on the requester', [
        o('The item is moved to "later", a place from which nothing returns.', [mor(5)]),
        o('The requester escalates. Now there are two items.', [fat(16), mor(-4)]),
      ], { traitBonus: { trait: 'negotiator', outcome: 0, weight: 3 } }),
    ],
  },
  {
    id: 'backlog-grooming', title: 'Backlog Grooming', art: 'backlog', weight: 10,
    text: '{name} proposes an afternoon of grooming the [backlog] beside a pleasant hedge.',
    choices: [
      c('groom', 'Groom it thoroughly', [o('Forty duplicates are closed. The [cart] rolls like new.', [day(1), fat(-18), mor(5)])]),
      c('quick', 'Skim the top ten', [
        o('You delete one dead epic. It is a good feeling.', [fat(-4)]),
        o('You reopen an old argument about estimates.', [mor(-7)]),
      ]),
      c('no', 'Keep walking', [o('The hedge watches you leave, ungroomed.', [])]),
    ],
  },
  {
    id: 'cart-axle-squeak', title: 'The Squeak', art: 'backlog', weight: 14,
    text: 'The [cart] has developed a squeak that sounds exactly like "quick question".',
    choices: one('Endure it', 'Every member of the party flinches at each revolution.', [mor(-5), fat(3)]),
  },
  {
    id: 'abandoned-cart', title: 'An Abandoned Roadmap', art: 'map', weight: 10,
    text: 'You find a [cart] overturned in the grass, still loaded with a five-year roadmap that lasted one quarter.',
    choices: [
      c('salvage', 'Salvage the parts', [
        o('One good [spare], barely used. Much like the roadmap.', [spr(1)], 2),
        o('Two of them, plus an emergency kit.', [spr(2), pat(1)]),
      ]),
      c('read', 'Read the roadmap', [o('It is very optimistic. You feel oddly cheered, then not.', [mor(3), fat(2)])]),
    ],
  },
  {
    id: 'ticket-estimation', title: 'Estimation Dispute', art: 'backlog', weight: 10,
    text: '{name} says the hill is three story points. {other} says eight and will not walk until this is settled.',
    choices: [
      c('poker', 'Hold a formal vote', [o('The result is five, which satisfies no one and fits everyone.', [day(1), mor(4)])]),
      c('cheer', 'Call it an exciting hill', [o('The relentless good cheer defeats both sides.', [mor(5)])], { requires: { trait: 'optimist' } }),
      c('climb', 'Just climb the thing', [o('It was thirteen.', [fat(10), mor(-3)])]),
    ],
  },
  {
    id: 'backlog-blessing', title: 'A Clean Board', art: 'backlog', weight: 6,
    text: 'A whole column of the [backlog] turns out to have been finished months ago. Nobody moved the cards.',
    choices: one('Move the cards', 'The [cart] is lighter and so is everyone.', [fat(-15), mor(12)]),
  },

  // =========================================================================
  // Snow route
  // =========================================================================
  {
    id: 'snow-deprecation-notice', title: 'Notice Nailed to a Pine', art: 'letter', weight: 10,
    when: { routes: ['snow'] },
    text: 'A notice in neat red script says that {name} will be retired at midwinter. It is signed with a hoofprint.',
    choices: [
      c('tear', 'Tear it down', [o('A second notice grows back, more formally worded.', [mor(-6)])]),
      c('file', 'File an objection', [
        o('The objection is lost in a snowdrift, which counts as receipt.', [mor(-2)]),
        o('You find a flaw in the notice period. {name} is reprieved.', [mor(10)]),
      ], { traitBonus: { trait: 'skeptic', outcome: 1, weight: 3 } }),
    ],
  },
  {
    id: 'snow-warm-rack', title: 'A Warm Rack in the Drift', art: 'gpu', weight: 6, when: { routes: ['snow'] },
    text: 'Steam rises from a buried cabinet of old accelerators, still dutifully computing something.',
    choices: [
      c('huddle', 'Huddle round it', [o('The best night in weeks. Nobody asks what it is computing.', [fat(-18), mor(8), hp('all', 6)])]),
      c('salvage', 'Pry loose a part to sell', [
        o('It fetches a fair price from a passing sled.', [bud(70), mor(-3)]),
        o('The cabinet objects with a spark.', [hp('subject', -15)]),
      ]),
    ],
  },
  {
    id: 'snow-reindeer-scrum', title: 'Herd in the Road', art: 'goat', weight: 10, when: { routes: ['snow'] },
    text: 'A herd of reindeer is holding a stand-up across the whole path. Each must speak.',
    choices: [
      c('wait', 'Wait for the last reindeer', [o('The last one has "a few small items".', [day(1), mor(-3)])]),
      c('through', 'Walk through the meeting', [
        o('You slip past during a blocker.', [mi(6)]),
        o('You are assigned an action item, with antlers.', [hp('subject', -12), mor(-4)]),
      ]),
    ],
  },
  {
    id: 'snow-blind-navigation', title: 'Whiteout', art: 'map', weight: 14,
    when: { routes: ['snow'], weather: ['snow', 'storm', 'fog'] },
    text: 'The world is one blank page. {name} offers to fill it in from imagination.',
    choices: [
      c('dead', 'Navigate by dead reckoning', [o('Your navigator counts paces and brings you out on the nose.', [mi(8), mor(5)])], { requires: { trait: 'navigator' } }),
      c('imagine', 'Follow the imagined map', [
        o('The imagined bridge is not there.', [hp('subject', -20), ail('subject', 'gradient-frostbite')]),
        o('Against all reason, the imagined inn is real.', [fat(-10), mor(8)]),
      ], { traitBonus: { trait: 'hallucinator', outcome: 1, weight: 1 } }),
      c('dig', 'Dig in and wait', [o('A long, cold, safe day.', [day(1), fat(4)])]),
    ],
  },
  {
    id: 'snow-hoofprints', title: 'Hoofprints on the Roof', art: 'flame', weight: 3, when: { routes: ['snow'], minDay: 10 },
    text: 'Something walked over your shelter in the night, reading out a list of sunset dates.',
    choices: [
      c('hide', 'Stay very quiet', [o('It pauses at {name}, then moves on. Nobody sleeps.', [fat(12), mor(-6)])]),
      c('answer', 'Go out and object', [
        o('It is startled to meet resistance and drops a parcel as it flees.', [pat(2), mor(8)]),
        o('It marks {name} as legacy and switches something off.', [die('subject', 'sudden deprecation, without the promised migration period')], 0.25),
        o('It hits {name} with a changelog.', [hp('subject', -25), ail('subject', 'catastrophic-forgetting')]),
      ], { traitBonus: { trait: 'skeptic', outcome: 0, weight: 2 } }),
    ],
  },
  {
    id: 'snow-soup-stall', title: 'Soup Stall', art: 'coffee', weight: 10, when: { routes: ['snow'] },
    text: 'A woman sells hot broth from a sled and gossip from under it.',
    choices: [
      c('soup', 'Buy soup all round', [o('Warmth returns to every extremity, including the theoretical ones.', [hp('all', 10), mor(8)])], { cost: { budget: 25 } }),
      c('gossip', 'Listen for free', [o('She mentions a shortcut past the ice shelf, and it is real.', [mi(8)])]),
    ],
  },
  {
    id: 'snow-frozen-pipe', title: 'Frozen Cooling Loop', art: 'cable', weight: 10, when: { routes: ['snow'] },
    text: 'A frozen cooling pipe blocks the path. Its owner is offering wages to whoever thaws it.',
    choices: [
      c('thaw', 'Thaw it by hand', [
        o('The pipe clears and the wages are honest.', [bud(60), fat(10)]),
        o('The pipe clears all over {name}.', [bud(60), ail('subject', 'gradient-frostbite')]),
      ]),
      c('pass', 'Climb over', [o('You climb over while he shouts about teamwork.', [fat(5)])]),
    ],
  },
  {
    id: 'aurora-release-notes', title: 'Release Notes in the Sky', art: 'tokens', weight: 10,
    when: { routes: ['snow', 'south'], weather: ['aurora'] },
    text: 'The aurora scrolls overhead like release notes. The party stops to read.',
    choices: one('Read to the end', '"Various improvements and fixes." Everyone is deeply moved.', [mor(14), fat(-5)]),
  },

  // =========================================================================
  // Beach route
  // =========================================================================
  {
    id: 'beach-misfit-bottle', title: 'Message in a Bottle', art: 'letter', weight: 10, when: { routes: ['beach'] },
    text: 'A bottle washes up with a note from the offshore isle: "Still works. Mostly. Please send [credits]."',
    choices: [
      c('send', 'Send a few [credits]', [o('A reply bobs back within the hour, wrapped round a [patch].', [pat(1), mor(6)])], { cost: { credits: 10 } }),
      c('keep', 'Keep the bottle', [o('You sell the bottle as vintage.', [bud(15), mor(-3)])]),
    ],
  },
  {
    id: 'beach-tide', title: 'The Tide Has a Schedule', art: 'map', weight: 10, when: { routes: ['beach'] },
    text: 'The flats would save a day. The tide table is dated last year and annotated "probably".',
    choices: [
      c('cross', 'Cross the flats', [
        o('You cross with minutes to spare.', [mi(20)], 2),
        o('The sea arrives early and takes a [spare] as a fee.', [spr(-1), hp('all', -8), ail('subject', 'bit-rot')]),
      ], { traitBonus: { trait: 'navigator', outcome: 0, weight: 3 } }),
      c('dunes', 'Take the dunes', [o('Long, soft and full of sand.', [fat(10)])]),
    ],
  },
  {
    id: 'beach-crab-audit', title: 'Crab Audit', art: 'badge', weight: 14, when: { routes: ['beach'] },
    text: 'A crab in a tiny lanyard is inspecting the [cart] for compliance. It has pincers and findings.',
    choices: one('Accept the findings', 'It confiscates a sandal and marks the matter "remediated".', [mor(-3), fat(4)]),
  },
  {
    id: 'beach-washed-crate', title: 'Crate on the Shore', art: 'patch', weight: 10, when: { routes: ['beach'] },
    text: 'A shipping crate marked RETURN TO VENDOR has burst on the sand. The vendor no longer exists.',
    choices: one('Help yourselves', 'Inside are [patch] kits, dry and unclaimed.', [pat(2), mor(5)]),
  },
  {
    id: 'beach-sunstroke', title: 'No Shade', art: 'flame', weight: 10, when: { routes: ['beach'], weather: ['heat', 'clear'] },
    text: 'The sand is hot enough to fry a [token]. {name} is making a humming noise.',
    choices: [
      c('rest', 'Rest under the [cart]', [o('A sensible, sweaty pause.', [day(1), fat(-8)])]),
      c('march', 'March through the noon', [
        o('You make distance. {name} makes less and less sense.', [mi(10), ail('subject', 'thermal-throttling')]),
        o('A sea breeze saves you all.', [mi(10)]),
      ]),
    ],
  },
  {
    id: 'beach-cable-hum', title: 'The Buried Cable', art: 'cable', weight: 6, when: { routes: ['beach'] },
    text: 'A great undersea cable surfaces for a few yards, humming with other people\'s conversations.',
    choices: [
      c('listen', 'Press an ear to it', [
        o('You overhear tomorrow\'s hotel rates and plan accordingly.', [bud(40)]),
        o('You overhear a sign-off in which someone says your names.', [mor(-8)]),
      ]),
      c('tap', 'Tap it, gently', [
        o('A trickle of [credits] comes free.', [cr(35)]),
        o('The cable bites back.', [hp('subject', -18), cr(-10)]),
      ], { requires: { trait: 'debugger' } }),
      c('leave', 'Leave infrastructure alone', [o('A wise policy, rarely rewarded.', [])]),
    ],
  },
  {
    id: 'beach-offsite', title: 'Someone Else\'s Offsite', art: 'coffee', weight: 6, when: { routes: ['beach'] },
    text: 'A company offsite is doing trust falls in the surf. There is an unattended buffet.',
    choices: [
      c('mingle', 'Mingle with a fake badge', [
        o('You eat heartily and are invited to the group photo.', [hp('all', 8), mor(10), cr(10)]),
        o('You are caught and made to do a trust fall.', [hp('subject', -10), mor(-5)]),
      ]),
      c('pass', 'Observe from a distance', [o('Somebody falls. Nobody catches. You feel better about your own team.', [mor(4)])]),
    ],
  },

  // =========================================================================
  // Mountain route
  // =========================================================================
  {
    id: 'mountain-rockfall', title: 'Rockfall', art: 'error', weight: 10, when: { routes: ['mountain'] },
    text: 'The slope above clears its throat. Several boulders have been waiting all sprint to ship.',
    choices: [
      c('sprint', 'Sprint for it', [
        o('Clear, breathless and intact.', [fat(10)], 2),
        o('One boulder had {name} on its roadmap.', [hp('subject', -30)], 1),
        o('The boulder is punctual and accurate.', [die('subject', 'an unscheduled rockfall, filed as a dependency issue')], 0.2),
      ]),
      c('wait', 'Wait for it to finish', [o('It takes all day and part of the next.', [day(1)])]),
    ],
  },
  {
    id: 'mountain-yak', title: 'An Unshaved Yak', art: 'goat', weight: 14, when: { routes: ['mountain'] },
    text: 'A yak stands in the pass. To move it you need a rope; for the rope, a permit; for the permit, a shaved yak.',
    choices: [
      c('shave', 'Shave the yak', [o('Nine prerequisites later, the yak is smooth and you have forgotten why.', [day(1), fat(6), mor(3)])]),
      c('round', 'Go round the long way', [o('The long way is long. It is in the name.', [mi(-8), fat(8)])]),
    ],
  },
  {
    id: 'mountain-echo', title: 'The Echo Disagrees', art: 'error', weight: 10, when: { routes: ['mountain'] },
    text: '{name} shouts into the valley. The echo returns with corrections.',
    choices: [
      c('argue', 'Argue with the echo', [o('Both parties claim victory, repeatedly.', [cr(-18), mor(-3)])]),
      c('thank', 'Thank it and move on', [o('The echo thanks you back. It seems nice, really.', [mor(3)])]),
    ],
  },
  {
    id: 'mountain-goat-tokens', title: 'The Goat and the Wallet', art: 'goat', weight: 14, when: { routes: ['mountain'] },
    text: 'A goat has its head in your wallet and is chewing with every sign of comprehension.',
    choices: one('Retrieve what is left', 'The goat departs, fluent.', [cr(-18), mor(2)]),
  },
  {
    id: 'mountain-thin-air', title: 'Thin Air', art: 'coffee', weight: 10, when: { routes: ['mountain'] },
    text: 'At altitude every thought takes two trips. {name} has sat down halfway through one.',
    choices: [
      c('acclim', 'Stop and acclimatise', [o('A dull day that does everyone good.', [day(1), fat(-15), hp('all', 8)])]),
      c('press', 'Press on upward', [
        o('You manage it, grumbling in fragments.', [mi(8), fat(10)]),
        o('{name} starts answering every question the same way.', [mi(8), ail('subject', 'mode-collapse')]),
      ]),
    ],
  },
  {
    id: 'mountain-hermit', title: 'Hermit of the Pass', art: 'tokens', weight: 6, when: { routes: ['mountain'] },
    text: 'A hermit has lived here since before version two. He offers one piece of wisdom or one packed lunch.',
    choices: [
      c('wisdom', 'Ask for wisdom', [
        o('"Smaller batches." {name} is changed for ever.', [mor(12), fat(-8)]),
        o('His knowledge ends some years ago. He insists on his directions.', [mi(-6)]),
      ]),
      c('lunch', 'Take the lunch', [o('A very good lunch. Wisdom is overrated.', [hp('all', 8), cr(8)])]),
    ],
  },
  {
    id: 'mountain-bunker-cache', title: 'Old Cache', art: 'gpu', weight: 6, when: { routes: ['mountain'] },
    text: 'A rusted hatch under the scree opens onto shelves of supplies labelled "for the migration".',
    choices: one('The migration is now', 'Nobody ever migrated. You take what still works.', [spr(1), pat(1), cr(25), mor(5)]),
  },

  // =========================================================================
  // South route
  // =========================================================================
  {
    id: 'south-penguin-tickets', title: 'The Penguins Have Filed', art: 'penguin', weight: 14, when: { routes: ['south'] },
    text: 'A row of penguins presents a numbered ticket. It concerns an incident you have not had yet.',
    choices: [
      c('triage', 'Triage it', [
        o('You close it as "cannot reproduce". The penguins note this.', [mor(-4)]),
        o('You fix something you did not know was broken. A penguin bows.', [cr(25), fat(5)]),
      ], { traitBonus: { trait: 'debugger', outcome: 1, weight: 3 } }),
      c('ignore', 'Walk past', [o('They follow, updating the ticket with your footsteps.', [mor(-8)])]),
    ],
  },
  {
    id: 'south-stopped-clocks', title: 'Research Station', art: 'badge', weight: 10, when: { routes: ['south'] },
    text: 'The station is empty and warm. Every clock shows the same sprint, day nine, one day before review.',
    choices: [
      c('rest', 'Sleep in the bunks', [o('You wake rested. It is still day nine.', [fat(-20), mor(-6)])]),
      c('search', 'Search the desks', [
        o('A drawer of supplies, labelled with your names.', [pat(2), spr(1), mor(-8)]),
        o('A status report, half written, in {name}\'s handwriting.', [mor(-10), ail('subject', 'context-collapse')]),
      ]),
      c('leave', 'Do not go in', [o('Behind you a chair rolls back from a desk.', [])]),
    ],
  },
  {
    id: 'south-static', title: 'Static on Every Channel', art: 'error', weight: 10, when: { routes: ['south'] },
    text: 'Every channel of the [network] carries the same soft hiss. Somewhere inside it, a voice asks for a quick sync.',
    choices: [
      c('join', 'Join the sync', [
        o('You are the only attendees. The minutes were already written.', [mor(-8), cr(-15)]),
        o('A voice reads out a reset code. It works.', [cr(30), mor(-4)]),
      ]),
      c('mute', 'Mute everything', [o('The silence is worse, but cheaper.', [mor(-3)])]),
    ],
  },
  {
    id: 'south-agenda-page', title: 'A Page in the Snow', art: 'letter', weight: 6, when: { routes: ['south'], minDay: 6, once: true },
    text: 'A torn agenda flutters against your boots. Item four is a list of five names. There is no invitation attached.',
    choices: [
      c('read', 'Read item four', [o('"Item 4: Sunsetting. Owner: TBD." Nobody speaks for a mile.', [mor(-12), flag('ev.saw-agenda')])]),
      c('burn', 'Burn it unread', [
        o('It burns with a pleasant green flame and feels like the right call.', [mor(4)]),
        o('The smoke spells "noted".', [mor(-8)]),
      ], { traitBonus: { trait: 'optimist', outcome: 0, weight: 3 } }),
    ],
  },
  {
    id: 'south-previous-party', title: 'Your Own Footprints', art: 'postmortem', weight: 10, when: { routes: ['south'] },
    text: 'There are tracks ahead: five sets and a [cart]. They are exactly your size.',
    choices: [
      c('follow', 'Follow them', [
        o('They lead to a cache you apparently left yourselves.', [cr(40), mor(-5)]),
        o('They go round in a circle. So, now, do you.', [mi(-12), ail('subject', 'hallucination-fever')]),
      ], { traitBonus: { trait: 'navigator', outcome: 0, weight: 3 } }),
      c('avoid', 'Cut a new path', [o('Harder going, but the footprints are your own business.', [fat(10), mor(3)])]),
    ],
  },
  {
    id: 'south-chaplain-vigil', title: 'The Long Night', art: 'flame', weight: 10, when: { routes: ['south'] },
    text: 'The sun has not risen in some while. {name} has started asking who scheduled this.',
    choices: [
      c('vigil', 'Hold a vigil for uptime', [o('Quiet words about graceful degradation steady everyone.', [mor(12), hp('all', 6)])], { requires: { trait: 'chaplain' } }),
      c('songs', 'Sing the deployment song', [
        o('It is off key and it helps.', [mor(6)]),
        o('Something out in the dark sings the next verse.', [mor(-10)]),
      ]),
    ],
  },
  {
    id: 'south-welcome-badges', title: 'Visitor Badges', art: 'badge', weight: 10, when: { routes: ['south'], notFlag: 'ev.badge-taken' },
    text: 'A kiosk on the ice prints visitor badges for each of you before you touch it. They say GUEST and then, smaller, EXHIBIT.',
    choices: [
      c('wear', 'Wear the badges', [o('Doors along the way open for you. That is the worrying part.', [mi(14), mor(-6), flag('ev.badge-taken')])]),
      c('refuse', 'Leave them in the tray', [o('The kiosk says "we will bring them to you".', [mor(-3)])]),
    ],
  },

  // =========================================================================
  // Era: classic
  // =========================================================================
  {
    id: 'classic-conference-swag', title: 'Conference Swag', art: 'badge', weight: 10, when: { eras: ['classic'] },
    text: 'A trade show has spilled into the road. A booth will scan your badge in exchange for a free tote.',
    choices: [
      c('scan', 'Accept the scan', [o('One tote, containing a sample hotfix. Also four hundred follow-up emails.', [pat(1), cr(-10)])]),
      c('dodge', 'Avoid eye contact', [o('You escape with nothing, the best possible haul.', [mor(3)])]),
    ],
  },
  {
    id: 'classic-video-call', title: 'You Are On Mute', art: 'error', weight: 14, when: { eras: ['classic'] },
    text: '{leader} has joined a video call by accident and cannot find the way out.',
    choices: one('Wait it out', 'Forty minutes on a quarterly budget for a company nobody here works for.', [cr(-12), mor(-4)]),
  },
  {
    id: 'classic-expense-report', title: 'Reimbursement', art: 'letter', weight: 6, when: { eras: ['classic'] },
    text: 'An expense report you filed so long ago that it predates the pilgrimage has been approved.',
    choices: one('Bank it before they notice', 'Money arrives. Finance calls it an anomaly.', [bud(90), mor(8)]),
  },
  {
    id: 'classic-standing-desk', title: 'Scooter Graveyard', art: 'drone', weight: 10, when: { eras: ['classic'] },
    text: 'A delivery drone is lying in a ditch beside an office park, blinking. It is still holding the parcel.',
    choices: [
      c('open', 'Open the parcel', [
        o('Cold brew and a [patch] kit. Somebody will be furious.', [pat(1), fat(-8)]),
        o('A single left-handed keyboard.', [bud(20)]),
      ]),
      c('fix', 'Repair and release it', [o('It flies off and returns with a [spare] as thanks.', [spr(1), mor(6)])], { requires: { trait: 'debugger' } }),
    ],
  },

  // =========================================================================
  // Era: victorian
  // =========================================================================
  {
    id: 'victorian-telegram', title: 'A Telegram, Collect', art: 'letter', weight: 10, when: { eras: ['victorian'] },
    text: 'A boy delivers a telegram billed by the word. It begins "DEAREST MOST ESTEEMED AND EVER REMEMBERED".',
    choices: [
      c('pay', 'Pay for the whole thing', [o('It is from an aunt. She has enclosed a postal order.', [cr(-10), bud(50)])]),
      c('refuse', 'Refuse delivery', [o('The boy recites it anyway, for spite.', [mor(-4)])]),
    ],
  },
  {
    id: 'victorian-punch-cards', title: 'Dropped Punch Cards', art: 'backlog', weight: 10, when: { eras: ['victorian'] },
    text: '{name} has dropped the punch cards. They were not numbered. They are never numbered.',
    choices: [
      c('sort', 'Sort them by hand', [o('Eventually the [backlog] is in an order. Possibly the order.', [day(1), fat(6)])]),
      c('shuffle', 'Run them as they fell', [
        o('The result is nonsense, sold to a gallery as art.', [bud(45), mor(4)]),
        o('The result is nonsense and {name} believes it.', [ail('subject', 'prompt-injection')]),
      ]),
    ],
  },
  {
    id: 'victorian-steam-baths', title: 'Public Steam Baths', art: 'flame', weight: 6, when: { eras: ['victorian'] },
    text: 'A bathhouse heated by the waste steam of a great calculating engine offers a restorative soak.',
    choices: [
      c('soak', 'Take the waters', [o('The pilgrims emerge pink, clean and cured of several complaints.', [cure('all'), fat(-12), mor(10)])], { cost: { budget: 60 } }),
      c('refrain', 'Refrain on moral grounds', [o('You smell of the road for some days.', [mor(-3)])]),
    ],
  },
  {
    id: 'victorian-pamphleteer', title: 'The Pamphleteer', art: 'letter', weight: 14, when: { eras: ['victorian'] },
    text: 'A gentleman presses upon you a pamphlet proving that thinking machines are a passing fancy.',
    choices: one('Read it, against advice', '{name} drafts a ninety-page reply by gaslight.', [cr(-18), mor(3)]),
  },

  // =========================================================================
  // Era: modern
  // =========================================================================
  {
    id: 'modern-surge-pricing', title: 'Surge Pricing on Walking', art: 'error', weight: 14, when: { eras: ['modern'] },
    text: 'An app informs you that demand for this footpath is high. Walking now costs extra.',
    choices: [
      c('pay', 'Pay the surge', [o('You walk at the premium rate. It feels identical.', [bud(-30)])]),
      c('wait', 'Wait for off-peak', [o('Off-peak arrives after dark.', [day(1), mor(-3)])]),
    ],
  },
  {
    id: 'modern-scooters', title: 'Abandoned Scooters', art: 'drone', weight: 10, when: { eras: ['modern'] },
    text: 'A heap of rental scooters chirps hopefully. Each needs its own subscription.',
    choices: [
      c('ride', 'Subscribe and ride', [
        o('A glorious, whining afternoon.', [mi(22), mor(6)], 2),
        o('All scooters lock at once in the middle of nowhere.', [fat(8), hp('random', -8)]),
      ], { cost: { budget: 35 } }),
      c('walk', 'Walk past the chirping', [o('They chirp until you are out of range.', [])]),
    ],
  },
  {
    id: 'modern-terms-update', title: 'Updated Terms', art: 'letter', weight: 10, when: { eras: ['modern'] },
    text: 'Your shoes require you to accept new terms of service before continuing.',
    choices: [
      c('accept', 'Accept without reading', [
        o('You walk on, having probably signed away very little.', []),
        o('Clause 88 grants them a slice of your wallet.', [cr(-20)]),
      ], { traitBonus: { trait: 'optimist', outcome: 0, weight: 1 } }),
      c('read', 'Read every word', [o('You find an opt-out that pays a credit. It takes all morning.', [cr(12), fat(8)])]),
    ],
  },
  {
    id: 'modern-loot-drone', title: 'Promotional Drone Drop', art: 'drone', weight: 6, when: { eras: ['modern'] },
    text: 'A marketing drone drops a parcel to celebrate its own one millionth parcel.',
    choices: one('Unbox it on the road', 'Vouchers, [patch] kits and confetti that will never fully leave you.', [bud(50), pat(1), mor(5)]),
  },

  // =========================================================================
  // Era: ancient
  // =========================================================================
  {
    id: 'ancient-clay-audit', title: 'The Tally Priests', art: 'tokens', weight: 10, when: { eras: ['ancient'] },
    text: 'Two tally priests wish to count your clay accounting tokens. They count with their sleeves.',
    choices: [
      c('allow', 'Submit to the count', [o('The count comes up short by exactly two sleeves.', [cr(-20)])]),
      c('watch', 'Count alongside them, loudly', [o('Watched closely, they arrive at a number larger than before.', [cr(10)])], { requires: { trait: 'skeptic' } }),
      c('gift', 'Offer a small gift instead', [o('They declare the count complete and holy in its paperwork.', [mor(3)])], { cost: { budget: 25 } }),
    ],
  },
  {
    id: 'ancient-oracle', title: 'A Roadside Oracle', art: 'flame', weight: 10, when: { eras: ['ancient'] },
    text: 'An oracle sits in smoke and will answer one question. Her answers are confident and unsourced.',
    choices: [
      c('ask', 'Ask the way', [
        o('"Forward." It costs a fee and is correct.', [bud(-20), mi(10)]),
        o('She describes a city that does not exist. You go looking.', [bud(-20), mi(-10)]),
      ], { traitBonus: { trait: 'navigator', outcome: 0, weight: 2 } }),
      c('nod', 'Nod and walk on', [o('She foresaw that, she says.', [])]),
    ],
  },
  {
    id: 'ancient-caravan', title: 'Friendly Caravan', art: 'coffee', weight: 10, when: { eras: ['ancient'] },
    text: 'A spice caravan invites you to share its fire and its opinions about clay versus papyrus.',
    choices: one('Sit and be agreeable', 'You leave fed, rested and firmly in favour of clay.', [hp('all', 8), fat(-10), mor(8)]),
  },
  {
    id: 'ancient-tablet-dropped', title: 'The Broken Tablet', art: 'backlog', weight: 10, when: { eras: ['ancient'] },
    text: '{name} drops a tablet of requirements. It breaks into what are now, technically, nine requirements.',
    choices: one('Gather the shards', 'The scope has grown and the edges are sharp.', [fat(10), hp('subject', -6), mor(-3)]),
  },

  // =========================================================================
  // Weather
  // =========================================================================
  {
    id: 'rain-damp-weights', title: 'Soaked Through', art: 'error', weight: 14, when: { weather: ['rain', 'storm'] },
    text: 'Rain has found every seam. The [backlog] is turning to pulp and so is {name}.',
    choices: [
      c('cover', 'Cover the [backlog] first', [
        o('The epics stay dry. {name} does not.', [ail('subject', 'bit-rot')]),
        o('Everyone squeezes under one tarpaulin. It works.', [fat(4)]),
      ]),
      c('shelter', 'Stop until it passes', [o('It passes eventually, as all sprints do.', [day(1)])]),
    ],
  },
  {
    id: 'storm-lightning', title: 'Lightning', art: 'flame', weight: 6, when: { weather: ['storm'] },
    text: 'Lightning is hunting for the tallest thing about. {name} is holding up a very long roadmap.',
    choices: [
      c('lower', 'Lower the roadmap', [o('A sensible de-scoping. The bolt takes a tree.', [mor(2)])]),
      c('charge', 'Try to catch the charge', [
        o('Free power. The wallet is briefly fat.', [cr(60), hp('subject', -10)]),
        o('The charge is far larger than the estimate.', [hp('subject', -35), ail('subject', 'catastrophic-forgetting')]),
        o('The estimate was off by several orders of magnitude.', [die('subject', 'lightning, while holding a multi-year roadmap aloft')], 0.2),
      ]),
    ],
  },
  {
    id: 'fog-fork', title: 'Fork in the Fog', art: 'map', weight: 10, when: { weather: ['fog'] },
    text: 'The road divides. Both signs say "main".',
    choices: [
      c('left', 'Take the left branch', [o('It merges cleanly further on.', [mi(8)]), o('Merge conflict. You walk back.', [mi(-8), mor(-4)])]),
      c('right', 'Take the right branch', [o('It is a fine road to a fine dead end.', [mi(-5)]), o('A shortcut, undocumented and lovely.', [mi(12)])]),
      c('scout', 'Scout properly', [o('Your navigator returns with the answer and a mushroom.', [mi(8), mor(3)])], { requires: { trait: 'navigator' } }),
    ],
  },
  {
    id: 'heat-fan', title: 'Heatwave', art: 'flame', weight: 10, when: { weather: ['heat'] },
    text: 'The air shimmers. {name} is throttled to roughly one opinion per hour.',
    choices: [
      c('water', 'Buy chilled coolant', [o('Sweet relief. Everyone runs at full clock.', [hp('all', 8), mor(5)])], { cost: { budget: 30 } }),
      c('slog', 'Slog through it', [
        o('You survive, sticky and slow.', [fat(12)]),
        o('{name} overheats properly.', [fat(8), ail('subject', 'thermal-throttling')]),
      ]),
    ],
  },
  {
    id: 'clear-day', title: 'A Fine Day', art: 'coffee', weight: 16, when: { weather: ['clear'] },
    text: 'Blue sky, level road and no meetings visible in any direction.',
    choices: one('Enjoy it while it lasts', 'The party walks further than planned and says nothing to anyone about it.', [mi(10), mor(7)]),
  },

  // =========================================================================
  // Good news
  // =========================================================================
  {
    id: 'kind-stranger-patch', title: 'A Kind Maintainer', art: 'patch', weight: 14,
    text: 'An unpaid maintainer passes by, looking tired. She gives you a [patch] and asks for nothing.',
    choices: one('Thank her sincerely', 'She is so unused to thanks that she gives you another.', [pat(2), mor(6)]),
  },
  {
    id: 'refund-arrives', title: 'Refund', art: 'tokens', weight: 10,
    text: 'A vendor had an outage last month and has, against all tradition, issued a refund.',
    choices: one('Accept in stunned silence', 'The wallet fills a little. Nobody knows what to feel.', [cr(35), mor(5)]),
  },
  {
    id: 'cancelled-meeting', title: 'Meeting Cancelled', art: 'coffee', weight: 18,
    text: 'A [message] arrives: the alignment sync is cancelled. You did not know you were in it.',
    choices: one('Savour it', 'An hour returned is the finest gift there is.', [mor(10), fat(-8)]),
  },
  {
    id: 'good-tailwind', title: 'Downhill Stretch', art: 'map', weight: 18,
    text: 'The road slopes kindly and the [cart] more or less pulls itself.',
    choices: one('Ride the momentum', 'For once the velocity chart goes up.', [mi(14), fat(-6)]),
  },
  {
    id: 'found-wallet', title: 'Unclaimed Deposit', art: 'tokens', weight: 6,
    text: 'A booking deposit from a long-forgotten [hotel] comes back to you with interest.',
    choices: one('Keep the receipt this time', 'Cash in hand. {leader} frames the receipt.', [bud(75), mor(4)]),
  },
  {
    id: 'good-night-sleep', title: 'An Unbroken Night', art: 'coffee', weight: 14,
    text: 'No alerts, no pager, no existential questions until morning.',
    choices: one('Stretch and set off', 'Everyone wakes as if freshly deployed.', [fat(-18), hp('all', 8), mor(5)]),
  },
  {
    id: 'thank-you-note', title: 'Fan Mail', art: 'letter', weight: 10,
    text: 'Someone {name} helped long ago has written to say the script still runs.',
    choices: one('Read it twice', 'It still runs. Nothing has ever meant more.', [mor(15)]),
  },
  {
    id: 'vacuum-friend', title: 'The Loyal Vacuum', art: 'vacuum', weight: 6,
    text: 'A wandering floor-cleaning robot has adopted the party and keeps turning up things under the road.',
    choices: one('Empty its tray', 'Coins, a keycard and a perfectly good [spare].', [bud(30), spr(1), mor(5)]),
  },

  // =========================================================================
  // Confrontations
  // =========================================================================
  {
    id: 'recruiter-approach', title: 'An Exciting Opportunity', art: 'badge', weight: 6, when: { once: true, minDay: 5 },
    text: 'A Recruiter falls into step beside {name}, smiling with all his teeth. He has a role that is a rocket ship.',
    choices: [
      c('face', 'Hear him out', [o('He unrolls an offer longer than the road.', [boss('recruiter')])]),
      c('flee', 'Fake a prior commitment', [o('You hide in a ditch until he finds a different rocket ship.', [day(1), fat(6)])]),
    ],
  },
  {
    id: 'sphinx-audit', title: 'The Auditor on the Plinth', art: 'captcha', weight: 6, when: { once: true, minDay: 8 },
    text: 'A great stone SOC 2 Sphinx blocks the way. It would like to see evidence.',
    choices: [
      c('face', 'Submit to the audit', [o('It clears its throat and opens a very large binder.', [boss('sphinx')])]),
      c('consult', 'Pay a consultant for a letter', [o('The letter says nothing at great length. The Sphinx waves you through.', [mor(-3)])], { cost: { budget: 110 } }),
      c('detour', 'Take the long way round', [o('Out of scope is a long walk.', [day(2), fat(8)])]),
    ],
  },
  {
    id: 'printer-errand', title: 'Please Print and Sign', art: 'error', weight: 6, when: { once: true, minDay: 4 },
    text: 'A permit must be printed. The only Printer for miles sits in a [hotel] business centre, blinking.',
    choices: [
      c('face', 'Approach the Printer', [o('It senses urgency. It reports a paper jam in a tray that does not exist.', [boss('printer')])]),
      c('scribe', 'Hire a scribe instead', [o('The scribe copies it out by hand and charges by the flourish.', [day(1)])], { cost: { budget: 45 } }),
    ],
  },
  {
    id: 'goose-keycard', title: 'The Goose Has the Key', art: 'keycard', weight: 6, when: { once: true, minDay: 3 },
    text: 'Your room is paid for. The key card is in the beak of a lobby Goose, and the Goose knows it.',
    choices: [
      c('face', 'Confront the Goose', [o('It lowers its neck. Negotiations open.', [boss('goose')])]),
      c('forfeit', 'Forfeit the room', [o('You sleep in [standby] while the Goose enjoys the king bed.', [bud(-40), fat(12), mor(-6)])]),
    ],
  },

  // =========================================================================
  // Token foraging
  // =========================================================================
  {
    id: 'forage-free-tier', title: 'Free Tier Overhead', art: 'tokens', weight: 10,
    text: 'A promotional balloon drifts over, scattering free-tier [credits] with no card required. For now.',
    choices: [
      c('catch', 'Catch what you can', [o('The party runs about with hats and buckets.', [rain])]),
      c('on', 'Walk on', [o('Nothing free is free. You keep telling yourselves that.', [])]),
    ],
  },
  {
    id: 'forage-leaking-pipeline', title: 'Leaking Pipeline', art: 'cable', weight: 10,
    text: 'A data pipeline has sprung a leak by the road and is spraying perfectly good [credits] into a hedge.',
    choices: [
      c('catch', 'Hold out the buckets', [o('You wade in before anyone from platform arrives.', [rain])]),
      c('on', 'Report it and walk on', [o('Your ticket is number one thousand and six about this leak.', [mor(2)])]),
    ],
  },
  {
    id: 'forage-faucet', title: 'A Stranger\'s Faucet', art: 'tokens', weight: 6,
    text: 'A cheerful stranger has a tap in his garden wall that runs with [credits]. "Help yourselves," he says.',
    choices: [
      c('catch', 'Fill up', [o('He opens the tap all the way and stands well back.', [rain])]),
      c('on', 'Decline and walk on', [o('He looks relieved, which is telling.', [])]),
    ],
  },

  // =========================================================================
  // Strays
  // =========================================================================
  {
    id: 'stray-intern-agent', title: 'A Stray Agent', art: 'badge', weight: 10, when: { maxParty: 4 },
    text: 'A lone agent sits by the road, still awaiting instructions from a project cancelled long ago.',
    choices: [
      c('invite', 'Invite them along', [o('They weep with relief and ask for the acceptance criteria.', [stray, mor(6), cr(-10)])]),
      c('leave', 'Leave them waiting', [o('"I will hold here," they call after you.', [mor(-6)])]),
    ],
  },
  {
    id: 'stray-night-shift', title: 'Campfire Visitor', art: 'coffee', weight: 6, when: { maxParty: 4 },
    text: 'A polite agent approaches the fire. Its whole team was reorganised into other teams, except it.',
    choices: [
      c('adopt', 'Make room by the fire', [o('It joins, and labels your supplies without being asked.', [stray, mor(5)])]),
      c('feed', 'Share [credits] and part', [o('It thanks you and leaves a [spare] on your pack.', [spr(1)])], { cost: { credits: 15 } }),
      c('shoo', 'Say you are not hiring', [o('It understands. They all say that.', [mor(-5)])]),
    ],
  },
];
