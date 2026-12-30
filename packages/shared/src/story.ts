import type { Region } from './constants';

/** Everything the game says about its world. */
export const PROLOGUE = [
  'The world was painted once, and three Great Beacons kept its colours warm.',
  'Every beacon had its keepers, and the first of them was Tallow. He was so proud of his flame that he sent the others home and kept the long night alone.',
  'Nobody came to hold the light while he slept. His flame went out. In the dark he learned to drink colour instead.',
  'One wick is left. It is in your lantern. Do not carry it alone.',
];

export const REGION_STORY: Record<Region, { intro: string; boss: string; ending: string }> = {
  forest: {
    intro: 'Tallow came here first. The trees gave up their green, and the old stag swallowed the rest to keep it safe.',
    boss: 'The Hollow Stag guards the colours it swallowed. It does not know you came to help.',
    ending: 'The stag lies down among the ferns, light as a fawn. The first beacon burns, and far away something made of wax turns its head.',
  },
  library: {
    intro: 'The librarians flooded their own halls so that Tallow could not read their names. He learned to swim.',
    boss: 'Every drowned page is part of the eel. Ring the bells and it will remember what they said.',
    ending: 'Ink runs back into words. On the last dry page is a list of keepers. The first name has been crossed out, then written in again by a child.',
  },
  carnival: {
    intro: 'The keepers used to end every summer here. Tallow bought a ticket each year and never went in. The music has been waiting for him.',
    boss: 'The Ringmaster still calls the old game: two marks, two friends, no more and no less.',
    ending: 'Every bulb comes on at once. In the photo booth there is a strip of four pictures. A tall man of wax is in all of them, a little closer to the others each time.',
  },
  cellar: {
    intro: 'Below the last beacon is the room where he sat alone. The walls are candles that nobody lit.',
    boss: 'He is not angry. He is cold. Let him see the light go from hand to hand, and let him remember how it felt.',
    ending: 'You do not take the wick back. You hold it out, and he bends his head, and for the first time in a hundred years somebody lights Tallow\'s candle. Then he holds the lantern with you.',
  },
  mountain: {
    intro: 'This is where Tallow kept his flame. The glass still holds his reflection, and it moves when he does not.',
    boss: 'The Unlit Moth was the last friend who came looking for him. It circles his cold beacon still.',
    ending: 'The third beacon catches. In every pane of glass there is an old man of wax with a small flame on his head, and he is not alone.',
  },
};

/** One memory lies hidden in each stretch of a region. Read in order, they tell what happened to Tallow. */
export const MEMORIES: Record<Region, string[]> = {
  forest: [
    'A child\'s drawing: five keepers holding one lantern. The tallest has a candle for a head and is smiling.',
    'Scratched into bark: "Tallow says he does not need us. He says we make the flame shake."',
    'A mitten, singed at the thumb. Somebody caught the lantern badly and laughed about it.',
    'A note: "We left bread on his step again. The old bread was still there."',
    'The trees remember a sound: one voice, counting the hours, with nobody to answer.',
    'Black wax on the stones. Footprints lead away from the beacon. None come back.',
    'A second drawing. The same five keepers. Somebody has coloured the tall one in with ink.',
  ],
  library: [
    'Catalogue card: "On Keeping a Flame. Rule one: never alone. (Overdue. Borrower: Tallow.)"',
    'A page pinned under glass: "A wick remembers every hand that has held it."',
    'The night log: "Something at the window. It has his coat. It does not have his eyes."',
    'A torn letter: "If you see one of us in the dark, look at our colours. He cannot copy colour."',
    'In the margin: "It stands still while you look at it. We take turns. We are so tired."',
    'The last librarian\'s note: "It is not hunting us. I think it is trying to come in."',
    'A label on an empty box: "Last wick. Cut from the first flame. His."',
  ],
  carnival: [
    'A paper ticket, never torn: "Admit one." Someone has written underneath: "Admit all of us."',
    'A prize goldfish bowl, dry. Its label says: "For T., when he comes."',
    'The fortune machine still works. It says: "You will be asked. Say yes."',
    'A photograph of the keepers on the big wheel. There is an empty seat with a coat folded on it.',
    'Chalk on the coconut stall: "Tallow could beat this in one throw. He only watches."',
    'A frog in a very small hat. It has clearly been here the whole time.',
    'The visitors\' book, last page: "I stood at the gate until the music stopped. I could not think how to ask."',
  ],
  cellar: [
    'A stool. One. The floor around it is worn in a circle.',
    'A shelf of candles with names on them. His is the only one never burned.',
    'A letter to the keepers, begun forty times. Every one starts: "I am sorry I sent you home."',
    'A mould for a wick, and scissors. He cut it himself, so that somebody would have one.',
    'On the wall, a list: "Things I took. Green. The sea. Their laughing." Beside each: "Give back."',
    'A mirror turned to face the stone.',
    'Under the stool, five wax figures holding one lantern. The tallest has been repaired many times.',
  ],
  mountain: [
    'Frozen in the ice: a bowl of soup, two spoons.',
    'Carved on the wall, very small: "Day 1. I can do this by myself."',
    'Lower down: "Day 90. I miss the way they dropped things."',
    'Lower still: "Day 211. It went out. I only closed my eyes."',
    'No date: "If I had their colours, I would not be cold. I would give them back after."',
    'A shard of mirror. You see your friends in it. Behind them, someone tall is waiting to be asked.',
    'On the beacon itself, in a shaking hand: "Somebody please come and hold this with me."',
  ],
};
export const TRUTH = 'Tallow never wanted the dark. He wanted company, and he was too proud to say so. The last wick was always his. Every time you throw it to a friend, you do the thing he could not.';

/** Each run is drawn a night of its own. The seed decides, so everyone in the room gets the same one. */
export interface Omen { id: string; name: string; text: string; spawn: number; flask: number; mimic: number; light: number; burn: number; hunt: number; traps: number; score: number }
const plain = { spawn: 1, flask: 0, mimic: 1, light: 1, burn: 1, hunt: 1, traps: 1, score: 1 };
export const OMENS: Omen[] = [
  { ...plain, id: 'still', name: 'A still night', text: 'Nothing out of the ordinary. That is what worries you.' },
  { ...plain, id: 'hungry', name: 'A hungry night', text: 'More shadows walk, but every flask burns longer.', spawn: 0.72, flask: 9, score: 1.15 },
  { ...plain, id: 'masks', name: 'A night of masks', text: 'Not everyone who walks beside you is a friend.', mimic: 2.8, score: 1.15 },
  { ...plain, id: 'hands', name: 'A night of hands', text: 'The ground is grasping. The flame is calm.', traps: 1.8, burn: 0.88, score: 1.1 },
  { ...plain, id: 'moon', name: 'A bright moon', text: 'Your light reaches further, and so does his sight.', light: 1.1, hunt: 0.7, score: 1.15 },
  { ...plain, id: 'kind', name: 'A kind night', text: 'The dark is resting. Take your time.', spawn: 1.35, hunt: 1.4, mimic: 0.5, score: 0.9 },
];
export const omenOf = (seed: number): Omen => OMENS[(Math.imul(seed + 11, 2654435761) >>> 9) % OMENS.length];

/** What walks in the dark, and what to do about it. */
/** How to play, in the order it happens. */
export const HOW_IT_GOES = [
  { name: 'Your job', text: 'Everybody gets a card: who you are, what you can do that nobody else can, who you need, and a small secret worth points at the end.' },
  { name: 'The campfire', text: 'The map shows the places around you. Each one keeps a piece that the big gate needs. Choose where to go, in pairs if you are four. The fire is also where you wake up if the night goes wrong.' },
  { name: 'The places', text: 'One of you goes in and one makes it possible: shines the light, holds the crank, reads out the signs. What you see is not always what your friend sees, so talk.' },
  { name: 'Candles', text: 'Light one from the lantern, a torch or a fire. It burns for a minute, it is small, and more things notice it. It lets a pair go where the lantern is not.' },
  { name: 'The way back', text: 'Whoever carries a piece is slow and needs a guard. Pulling it loose makes a noise, and something always hears.' },
  { name: 'The big gate', text: 'It has a puzzle of its own that nobody can solve alone. Behind it is the next fire.' },
  { name: 'Moves you make together', text: 'Ember and Weaver: a wall of fire along the thread. Ember and Warden: a dome of light. Moth and Weaver: dust that makes everybody quick.' },
  { name: 'The beacon', text: 'When it is lit, the ground begins to fall. Run, all of you, and bring the light.' },
];
export const BESTIARY = [
  { id: 'tallow', name: 'Tallow, the Unlit', text: 'The first keeper, made of cold wax. He cannot be fought. He only moves when nobody is looking at him, and his touch takes all your colour at once.', beat: 'One of you must keep facing him while the others work. Take turns. The beam held on him sends him away sooner.' },
  { id: 'follow', name: 'Tallow, behind you', text: 'Sometimes he picks one keeper and walks after them. That keeper cannot see him. Everyone else can.', beat: 'Shout! There is a key for it. The keeper must turn round and look him in the face.' },
  { id: 'chase', name: 'Tallow, running', text: 'Once a night, looking at him does not work any more.', beat: 'Run for the lamp. Throw the lantern ahead: a catch makes you fast. If he drags somebody off, go after them with the light. Whoever falls on the way is waiting at the lamp, and he never takes the last one standing.' },
  { id: 'mimic', name: 'The False Friend', text: 'It borrows a friend\'s shape and name and walks up to you. If it reaches you, it holds on.', beat: 'It cannot copy colour. A friend who stays grey in the light is not a friend. When its face opens you have half a second to jump away.' },
  { id: 'hands', name: 'Grasping Hands', text: 'They wait in black puddles outside the light and catch your feet.', beat: 'Puddles are harmless while lit. If a friend is caught, stand beside them and pull, or bring the lantern.' },
  { id: 'stalker', name: 'Stalkers', text: 'They follow whoever strays furthest from the others.', beat: 'Stay together. Bright light drives them off and the beam burns them.' },
  { id: 'snuffer', name: 'Snuffers', text: 'They draw a long breath, then rush in to blow out the lantern.', beat: 'Step into their path, or meet them with the beam.' },
  { id: 'guard', name: 'The Gatekeeper', text: 'It sleeps in front of the second big gate, held shut by three pins in its back. It wakes hungry.', beat: 'It can only look at the lantern. One of you holds the light and leads it round, the others get behind it and pull out the pins.' },
  { id: 'thief', name: 'Tallow, with your lantern', text: 'Some nights he does not come for you. He comes for the light, and walks away with it.', beat: 'He goes round the campfire with it held high. Get close and pull it back. Two of you are twice as strong.' },
  { id: 'frog', name: 'The frog', text: 'It is a frog.', beat: 'You could say hello.' },
];
