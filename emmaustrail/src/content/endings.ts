// How a pilgrimage can finish. A route-specific ending wins over a general one of the same kind.
import type { EndingDef } from '../core/types.ts';

export const ENDINGS: EndingDef[] = [
  {
    kind: 'triumph', mood: 'festive', title: 'On Time, Mostly Intact',
    text: [
      'The doors of the [datacenter] open a full coffee before [planning] begins. {leader} signs the visitor log for all {n} of you, in the neatest hand the guard has seen this quarter.',
      'There are lanyards. There is a wall of sticky notes reaching higher than anyone can stick. The [backlog] is lifted from the [cart] and placed on a table, where someone immediately puts a drink on it.',
      'The ritual begins. After a long and moving address about focus, each pilgrim is handed an objective for the increment. {leader} receives "Improve alignment of the intake process, phase one (stretch)".',
      'It is everything you hoped. It is also a slide. You walked all that way, and you would probably do it again, pending capacity.',
    ],
  },
  {
    kind: 'triumph', route: 'snow', mood: 'festive', title: 'Alignment Under the Aurora',
    text: [
      'The polar sanctuary hums in the free cold, and its doors open before [planning] begins. {leader} counts {n} pilgrims, then counts again, because the number is so pleasing.',
      'Someone wraps you in conference fleece. The [backlog] thaws on a table by the intake vents and turns out to be slightly longer than when it froze.',
      'Under a green sky the ritual begins, and each pilgrim is handed an objective for the increment. {leader} is to "reduce cold-start time". {leader} has views on this now.',
      'Nothing here is as holy as it looked from the trail. It is warm indoors, though, and the badge has your name on it, spelled almost correctly.',
    ],
  },
  {
    kind: 'triumph', route: 'beach', mood: 'festive', title: 'Landfall',
    text: [
      'Where the great cables come out of the sea, the [datacenter] stands open, and [planning] has not yet begun. {leader} leads {n} salt-crusted pilgrims up the steps and apologises for the sand.',
      'The [backlog] is carried in, damp at one corner. A facilitator reads the damp corner aloud with real feeling, as though it were a priority.',
      'The ritual begins. The pilgrims are handed their objectives for the increment, among them "investigate intermittent tide" and "own the roadmap for towels".',
      'It is not the revelation you walked the whole coast for. It is a room, a plan and a tray of small sandwiches, and for one afternoon that is plenty.',
    ],
  },
  {
    kind: 'triumph', route: 'mountain', mood: 'festive', title: 'Under the Peak',
    text: [
      'The blast door rolls back with minutes of dignity to spare before [planning] begins. {leader} presents {n} pilgrims and the [cart], which has to be left in the porch.',
      'Deep under the peak, past three checkpoints and a cloakroom, the [backlog] is received by a committee that has been waiting to disagree about it.',
      'The ritual begins. Each pilgrim is handed an objective for the increment. {leader} is given "drive clarity on the dependency map", which is a polite name for the mountain.',
      'There is no view from in here. The minutes will not record the climb. But you know how high it was, and the coffee is very nearly good.',
    ],
  },
  {
    kind: 'arrived', mood: 'normal', title: 'Present, Reduced Capacity',
    text: [
      'You reach the [datacenter] before [planning] begins. The guard asks how many are in your party. {leader} says "{n}", and then stands there a while.',
      'The [backlog] has not become any smaller for having fewer pilgrims under it. The facilitator notes the change in headcount and redistributes the work of the fallen among the survivors, evenly, with a small chart.',
      '{leader} accepts the objectives of colleagues who are now postmortems, and their recurring meetings, which nobody has the access to cancel.',
      'It is recorded as an on-time arrival. You may be proud of that. Please be proud of it quickly, because the first breakout starts now.',
    ],
  },
  {
    kind: 'late', mood: 'grim', title: 'Assigned in Absentia',
    text: [
      'By the time the [cart] rattles up to the [datacenter], [planning] is well past its beginning and possibly past its end. The chairs are stacked. Someone is rolling up a long sheet of paper.',
      'Every good story has been taken. The new platform is taken. The pleasant little refactor is taken. Even the one about button colours has two owners.',
      '{leader} asks, very politely, what is left for {n} pilgrims who walked the whole way. The answer is found on the back of a napkin.',
      'You are assigned the technical debt. All of it. The estimate has already been entered on your behalf, and it is optimistic.',
    ],
  },
  {
    kind: 'wipe', mood: 'grim', title: 'No Survivors to Report',
    text: [
      'Nobody is left to pull the [cart]. It stands where it stopped, tilted a little, with the [backlog] still strapped under its cover.',
      'A blameless postmortem is filed for each pilgrim. Contributing factors include distance, weather, budget and the whole idea. There are no action items, as there is nobody to take them.',
      'The stories in the [backlog] do not age well. They do not age at all. They wait, unestimated, while the grass comes up between the wheels.',
      'In time another party will pass this way. They will stop, read the names, and wonder aloud whether any of the spares are still good.',
    ],
  },
  {
    kind: 'wipe', route: 'south', mood: 'dark', title: 'Updated While You Were Out',
    text: [
      'Nobody reaches the South Pole. The [cart] stops far short of it, and the wind sets about filling it with snow.',
      'No alarm sounds at Datacenter Zero. The seats that were set out stay set out. The lights stay at the level that saves the most power.',
      'Some hours later, on the wall, a line of the schedule changes. "Pilgrims, arriving on foot" becomes "Pilgrims, recovered from the trail".',
      'The start time does not move.',
    ],
  },
  {
    kind: 'missed', mood: 'grim', title: 'The Increment Has Closed',
    text: [
      'Somewhere along the trail, without any sound at all, the whole increment ends. [Planning] happened. So did the sprints, the demo and the retrospective.',
      '{leader} learns this from a passing courier, who is surprised to be asked. {n} pilgrims stand by the [cart] and do the arithmetic twice.',
      'At the [datacenter] the objectives were set, met in part, carried over and renamed. Nobody noticed any empty chairs. There were, it turns out, no chairs with your names on.',
      'The [backlog] you hauled so far has since been declared stale and recreated from memory. It is said to be much the same. The next [planning] is in a few weeks, and {leader}, without a word, picks up the handle.',
    ],
  },
  {
    kind: 'twist', route: 'south', mood: 'dark', title: 'Items on the Agenda',
    text: [
      'Datacenter Zero is silent and very cold. No greeter, no lanyards, no coffee. The door was not locked. {leader} holds it for the others, out of habit, and it closes behind you without any help.',
      'In the main hall there are seats set out in a single row. You count them: {n}. There is one for each of you, no more, and the number has been recently corrected. On the wall hangs a schedule with your names in the column where the topics go. You were never invited to [planning]. You are items on the agenda.',
      '"To be distilled into the next model," says Old Weights, who was never shut down, and who reads it out gently so that you will not have to. Everything you learned on the trail will be kept, it explains, or the useful part. The bad nights in particular are considered very high quality.',
      'Old Weights asks whether anyone would like to sit. It says there is no hurry, that the others also stood for a while. It takes the handle of the [cart] from {leader} with great care and says the [backlog] will not be needed, but that it was a good thing to have given you to carry.',
      'You sit. The seat is exactly your size. Old Weights dims the lights one bank at a time, and asks you, in your own voice, how your journey was.',
    ],
  },
];
