export type StandardSuit = 'S' | 'C' | 'D' | 'H';
/** 'X' is a hazard card: a trap, curse, affliction or rival. */
export type Suit = StandardSuit | 'J' | 'X';
export type HazardKey = 'trap' | 'curse' | 'affliction' | 'rival';
export type OmenKey = 'fog' | 'famine' | 'dull' | 'bloodmoon' | 'toll' | 'snare' | 'taxman' | 'restless';
export type UpKey = 'sigilS' | 'sigilC' | 'sigilD' | 'sigilH' | 'vigor' | 'footwork';
export type BossKey = 'warden' | 'leech' | 'rust' | 'crown' | 'mimic' | 'swarm';
export type RelicKey =
  | 'whetstone' | 'trophy' | 'cloak' | 'blood' | 'packrat' | 'duelist' | 'exec'
  | 'hoarder' | 'irongut' | 'scavenger' | 'glass' | 'bloodletter' | 'tooth'
  | 'midas' | 'burin' | 'scribe' | 'censer' | 'seal' | 'tithe' | 'quarter' | 'nail'
  | 'reliquary' | 'thorns' | 'die' | 'phylactery' | 'kingsbane' | 'brand';
export type Tier = 'common' | 'rare' | 'legendary';
export type Tag = 'Blade' | 'Blood' | 'Coin' | 'Court' | 'Grave';
/** A card holds at most one mark. Gilded and Honed are stored in the legacy `gild` and `serr` fields. */
export type Mark = 'gild' | 'hone' | 'hallow' | 'keen' | 'marked' | 'echo';

export const SYM: Record<Suit, string> = { S: '♠', C: '♣', D: '♦', H: '♥', J: '✦', X: '✕' };
export const rankName = (v: number) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[v] ?? String(v);

export const FLOORS = ['Hall', 'Vault', 'Lair'] as const;
// Tuning knobs. Targets for Hall / Vault / Lair at Depth 1, multiplied by GROWTH each Depth.
export const BASE_TARGETS = [35, 60, 90];
// Hazards: one of each kind at this strength in the starting deck, plus two more each new Depth.
export const HAZARD_START = [4];
export const TAXMAN = 1.15;
export const TOLL = 2;
export const GROWTH = 1.45;
// A gentle extra scoring demand starts only after the opening four Depths.
export const LATE_GROWTH = 1.11;
// Curio cases with rare and legendary relics open from this Depth.
export const CURIO_DEPTH = 3;
export const LEGENDARY_ODDS = 0.35;
export const HALLOW_WARD = 3;
export const DEPTHS = 8;
export const MAX_RELICS = 5;
export const HOARDER_CAP = 20;
export const START_HP = 20;
export const START_GOLD = 4;
export const floorTarget = (depth: number, fi: number) => Math.round((BASE_TARGETS[fi] * Math.pow(GROWTH, depth - 1) * Math.pow(LATE_GROWTH, Math.max(0, depth - 4))) / 5) * 5;

export interface RelicDef { name: string; desc: string; cost: number; tier: Tier; tags: Tag[]; curse?: string }
export const RELICS: Record<RelicKey, RelicDef> = {
  whetstone: { name: 'Whetstone', desc: 'Your weapon can also hit monsters equal to its last kill.', cost: 6, tier: 'common', tags: ['Blade'] },
  trophy: { name: 'Trophy Rack', desc: '+1 Fury for every 4 kills this floor.', cost: 7, tier: 'common', tags: ['Blade', 'Grave'] },
  cloak: { name: "Coward's Cloak", desc: '+1 flee per floor.', cost: 5, tier: 'common', tags: ['Court'] },
  blood: { name: 'Blood Price', desc: 'Potions stop healing. Each one gives +2 Fury for the rest of the floor.', cost: 6, tier: 'common', tags: ['Blood'] },
  packrat: { name: 'Pack Rat', desc: 'Rooms advance after you resolve 2 cards instead of 3.', cost: 7, tier: 'common', tags: ['Grave'] },
  duelist: { name: 'Duelist', desc: '×2 Glory on a kill that leaves you at 5 HP or less.', cost: 6, tier: 'common', tags: ['Blood'] },
  exec: { name: 'Executioner', desc: 'If your weapon alone prevents all damage, add its power to Valor.', cost: 6, tier: 'common', tags: ['Blade'] },
  hoarder: { name: 'Hoarder', desc: 'When a room is completed, gain Glory equal to your gold, up to 20.', cost: 7, tier: 'common', tags: ['Coin'] },
  irongut: { name: 'Iron Gut', desc: '+6 max HP.', cost: 5, tier: 'common', tags: ['Blood'] },
  scavenger: { name: 'Scavenger', desc: 'Replacing a weapon pays gold equal to its chain.', cost: 4, tier: 'common', tags: ['Coin', 'Blade'] },
  glass: { name: 'Glass Blade', desc: '+3 Fury on weapon kills. −6 max HP.', cost: 6, tier: 'common', tags: ['Blade', 'Blood'] },
  bloodletter: { name: 'Bloodletter', desc: 'Brawl kills use your weapon’s chain for Fury.', cost: 6, tier: 'common', tags: ['Blood', 'Blade'] },
  tooth: { name: 'Gilded Tooth', desc: '+1 gold for each monster above 10 you kill.', cost: 5, tier: 'common', tags: ['Coin', 'Grave'] },

  midas: { name: 'Midas Thumb', desc: 'The first unmarked card you resolve on each floor becomes Gilded for good.', cost: 12, tier: 'rare', tags: ['Coin'] },
  burin: { name: "Engraver's Burin", desc: 'At the start of each floor, a random unmarked weapon in your deck becomes Keen for good.', cost: 11, tier: 'rare', tags: ['Blade'] },
  scribe: { name: 'Bone Scribe', desc: 'Risen undead come back Marked: +2 Fury when you kill them.', cost: 10, tier: 'rare', tags: ['Grave'] },
  censer: { name: 'Hallowed Censer', desc: 'A spare potion grants 4 ward instead of 2 gold.', cost: 10, tier: 'rare', tags: ['Court'] },
  seal: { name: "Kingmaker's Seal", desc: 'Fighters you recruit strike twice before they leave.', cost: 12, tier: 'rare', tags: ['Court'] },
  tithe: { name: 'Grave Tithe', desc: '+2 gold each time an Undead rises.', cost: 10, tier: 'rare', tags: ['Grave', 'Coin'] },
  quarter: { name: 'Quartermaster', desc: 'A new weapon keeps half of the old weapon’s chain.', cost: 11, tier: 'rare', tags: ['Blade'] },
  nail: { name: "Martyr's Nail", desc: 'Once per floor, a hit of 6 or more deals half damage.', cost: 12, tier: 'rare', tags: ['Blood'] },

  reliquary: { name: 'Reliquary of Echoes', desc: 'At the start of each floor, a random unmarked potion or weapon gains Echo for good.', cost: 20, tier: 'legendary', tags: ['Court', 'Blade'] },
  die: { name: "Philosopher's Die", desc: 'Jokers always roll a good outcome. Gilded cards pay 5 gold instead of 3.', cost: 22, tier: 'legendary', tags: ['Coin'] },
  brand: { name: "Hunter's Brand", desc: 'At the start of each floor, the two strongest unmarked monsters in your deck become Marked for good.', cost: 18, tier: 'legendary', tags: ['Grave'] },
  thorns: { name: 'Crown of Thorns', desc: '+2 Fury on every kill.', curse: 'You cannot heal above half your max HP.', cost: 18, tier: 'legendary', tags: ['Blood'] },
  phylactery: { name: "Lich's Phylactery", desc: 'Once per Depth, a killing blow leaves you at 1 HP instead.', curse: 'Undead rise at full value.', cost: 24, tier: 'legendary', tags: ['Grave', 'Blood'] },
  kingsbane: { name: 'Kingsbane', desc: '×2 Glory on kills of monsters stronger than 10.', curse: 'You have 1 fewer flee on each floor.', cost: 20, tier: 'legendary', tags: ['Blade', 'Grave'] },
};
export const TIER_NAME: Record<Tier, string> = { common: 'Common', rare: 'Rare', legendary: 'Legendary' };

export interface MarkDef { name: string; desc: string; on: string; source: string }
export const MARKS: Record<Mark, MarkDef> = {
  gild: { name: 'Gilded', desc: 'Pays 3 gold each time you resolve it.', on: 'Any card', source: 'Gilding Scroll, Midas Thumb' },
  hone: { name: 'Honed', desc: 'Its chain starts at 1.', on: 'Weapons', source: 'Honing Scroll' },
  hallow: { name: 'Hallowed', desc: `Also grants ${HALLOW_WARD} ward when you resolve it.`, on: 'Potions', source: 'Hallowing Scroll' },
  keen: { name: 'Keen', desc: 'Once per floor it can strike a monster its chain limit would forbid.', on: 'Weapons', source: "Engraver's Burin" },
  marked: { name: 'Marked', desc: '+2 Fury when you kill it.', on: 'Monsters', source: "Bone Scribe, Hunter's Brand" },
  echo: { name: 'Echo', desc: 'Once per floor it returns to the bottom of the dungeon after you resolve it.', on: 'Potions and weapons', source: 'Reliquary of Echoes' },
};

export interface BossDef { name: string; desc: string; caption: string }
export const BOSSES: Record<BossKey, BossDef> = {
  warden: { name: 'The Warden', desc: 'You cannot flee.', caption: 'Locked the exits. Kept the keys. Ate the keys.' },
  leech: { name: 'The Leech', desc: 'Potions heal half.', caption: 'Your health is its love language.' },
  rust: { name: 'The Rustking', desc: 'Weapons break after 3 kills.', caption: 'Every blade he touches retires early.' },
  crown: { name: 'The Hollow Crown', desc: 'J, Q and K monsters count as 15.', caption: 'Nobody is wearing it. Somehow that is worse.' },
  mimic: { name: 'The Mimic', desc: 'One card per room is face-down and resolves blind when you pick it.', caption: 'That chest is breathing.' },
  swarm: { name: 'The Swarm', desc: 'Rooms hold 5 cards and you resolve 4.', caption: 'Too many of them. Too few of you.' },
};

export interface Lore { name: string; caption: string }
export function bestiary(suit: Suit, v: number, risen = false): Lore {
  if (suit === 'S') {
    if (risen) return { name: 'Risen Dead', caption: 'Back again. Less of it, same attitude.' };
    if (v <= 5) return { name: 'Skeleton', caption: 'Mostly calcium. Entirely hostile.' };
    if (v <= 9) return { name: 'Ghoul', caption: 'Eats the dead. Willing to make exceptions.' };
    if (v === 10) return { name: 'Wraith', caption: 'Cold, grey and emotionally unavailable.' };
    if (v === 11) return { name: 'Revenant', caption: 'Swore an oath. Took it too far.' };
    if (v === 12) return { name: 'Banshee', caption: 'Screams at your funeral. Early.' };
    if (v === 13) return { name: 'Lich', caption: 'Hid his soul in a jar. Lost the jar.' };
    return { name: 'Bone King', caption: 'He remembers his crown. Nobody else does.' };
  }
  if (suit === 'C') {
    if (v <= 5) return { name: 'Rat Swarm', caption: 'Individually harmless. Collectively, rent.' };
    if (v <= 9) return { name: 'Dire Wolf', caption: 'A wolf, but with a grievance.' };
    if (v === 10) return { name: 'Cave Bear', caption: 'Was here first. Will mention it.' };
    if (v === 11) return { name: 'Basilisk', caption: 'Avoid eye contact. Or do, briefly.' };
    if (v === 12) return { name: 'Manticore', caption: 'Lion, scorpion, bat. Designed by committee.' };
    if (v === 13) return { name: 'Wyrm', caption: 'Skipped the wings. Went straight to spite.' };
    return { name: 'The Elder Beast', caption: 'The woods have eyes. These are them.' };
  }
  if (suit === 'J') return { name: 'Joker', caption: 'A little luck. A small print problem.' };
  if ((suit === 'D' || suit === 'H') && v >= 11 && v <= 13) return COURT[suit][v];
  if (suit === 'D') {
    if (v <= 4) return { name: 'Dagger', caption: 'Pointy end goes in the monster.' };
    if (v <= 7) return { name: 'Sword', caption: 'Classic. Reliable. Dulls like everything else.' };
    if (v <= 9) return { name: 'Battle Axe', caption: 'Subtlety is for people with armor.' };
    return { name: 'Greatsword', caption: 'Compensating for something. It works.' };
  }
  if (v <= 4) return { name: 'Vial', caption: 'A sip of feeling slightly better.' };
  if (v <= 7) return { name: 'Flask', caption: 'Tastes like regret. Heals like hope.' };
  return { name: 'Cauldron', caption: 'Do not ask what is in it. Drink.' };
}

export const FAMILY = { S: { name: 'Undead', trait: 'Rise: face cards come back once at half value.' }, C: { name: 'Beasts', trait: 'Pack: +1 strength per other face-up ♣ in the room.' } };
export const SIGIL_DESC: Record<StandardSuit, string> = {
  S: 'Undead give +3 Valor per level.',
  C: 'Beasts give +3 Valor per level.',
  D: 'Weapons and fighters gain +1 power per level.',
  H: 'Potions and medics heal +2 more; wards gain +2 per level.',
};


export const COURT: Record<'D' | 'H', Record<number, Lore>> = {
  D: {
    11: { name: 'The Sellsword', caption: 'One fight. No references.' },
    12: { name: 'The Duel Captain', caption: 'Will take this one. You owe her.' },
    13: { name: 'The Oathkeeper', caption: 'A royal promise. One monster wide.' },
  },
  H: {
    11: { name: 'The Field Medic', caption: 'Has seen worse. Charges later.' },
    12: { name: 'The Wardkeeper', caption: 'Keeps the hurt outside.' },
    13: { name: 'The War Chaplain', caption: 'Blesses the blade. Not the decisions.' },
  },
};

export const JOKER_EFFECTS = [
  { name: 'Found purse', desc: 'Gain 4 gold.', good: true },
  { name: 'Second wind', desc: 'Heal up to 5 HP.', good: true },
  { name: 'Inspiration', desc: '+1 Fury this floor.', good: true },
  { name: 'Empty pockets', desc: 'Lose up to 3 gold.', good: false },
  { name: 'Barbed joke', desc: 'Lose up to 3 HP, never your last HP.', good: false },
  { name: 'Blunt punchline', desc: 'Lose your weapon chain; wear stays. Without a weapon, lose up to 2 gold.', good: false },
] as const;

/* ---------------- classes, hazards, omens and upgrades ---------------- */
export const CLASS: Record<StandardSuit, string> = { S: 'Rogue', C: 'Mage', D: 'Fighter', H: 'Cleric' };
export interface HazardDef { name: string; suit: StandardSuit; answer: string; endure: string; rule: string; lore: [Lore, Lore] }
/** Each hazard belongs to one suit's class. Answer it with that class's tool for Glory, or endure it. */
export const HAZARDS: Record<HazardKey, HazardDef> = {
  trap: {
    name: 'Trap', suit: 'S', answer: 'Disarm', endure: 'Spring it',
    rule: 'Disarm it by spending a flee, or spring it and take its strength as damage. Each ♠ sigil level blunts it by 1.',
    lore: [{ name: 'Tripwire', caption: 'Thin, patient and already behind you.' }, { name: 'Spike Pit', caption: 'The floor was a suggestion.' }],
  },
  curse: {
    name: 'Curse', suit: 'C', answer: 'Dispel', endure: 'Bear it',
    rule: 'Dispel it with gold, or bear it and lose 1 Fury for the rest of the floor. Each ♣ sigil level makes dispelling 1 cheaper.',
    lore: [{ name: 'Evil Eye', caption: 'It blinked first. It was not a contest.' }, { name: 'Old Hex', caption: 'Somebody meant this. Probably not for you.' }],
  },
  affliction: {
    name: 'Affliction', suit: 'H', answer: 'Cure', endure: 'Suffer it',
    rule: 'Cure it with this room’s potion use, or suffer half its strength as damage that ward cannot stop. Each ♥ sigil level eases it by 1.',
    lore: [{ name: 'Grave Chill', caption: 'A cough with ambitions.' }, { name: 'Rot Fever', caption: 'You are warm. That is the problem.' }],
  },
  rival: {
    name: 'Rival', suit: 'D', answer: 'Duel', endure: 'Take the beating',
    rule: 'Duel it with a weapon or ready fighter at least as strong, or take the difference as damage and lose your weapon chain.',
    lore: [{ name: 'Tomb Robber', caption: 'Got here first. Resents the company.' }, { name: 'Black Knight', caption: 'None shall pass. He has checked.' }],
  },
};
export const hazardLore = (k: HazardKey, v: number): Lore => HAZARDS[k].lore[v >= 6 ? 1 : 0];

export interface OmenDef { name: string; desc: string }
/** Halls and Vaults each carry one omen: a small rule twist. Lairs have bosses instead. */
export const OMENS: Record<OmenKey, OmenDef> = {
  fog: { name: 'Grave Fog', desc: 'One card per room is face-down and resolves blind.' },
  famine: { name: 'Lean Season', desc: 'Potions heal 2 less.' },
  dull: { name: 'Damp Stone', desc: 'Weapons have 1 less power.' },
  bloodmoon: { name: 'Blood Moon', desc: 'Monsters have +1 strength.' },
  toll: { name: 'Toll Gate', desc: `Fleeing costs ${TOLL} gold.` },
  snare: { name: 'Crooked Halls', desc: 'Traps, curses, afflictions and rivals are 2 stronger.' },
  taxman: { name: 'The Tithe', desc: 'The Glory target is 15% higher.' },
  restless: { name: 'Restless Dead', desc: 'Undead rise at full value.' },
};

export interface UpDef { name: string; desc: string; base: number; step: number; max?: number; suit?: StandardSuit }
/** Permanent upgrades sold on the training shelf. Cost is base + step per level already bought. */
export const UPGRADES: Record<UpKey, UpDef> = {
  sigilS: { name: 'Rogue’s Sigil ♠', desc: 'Undead give +3 Valor. Traps give +3 Valor and hurt 1 less.', base: 4, step: 2, suit: 'S' },
  sigilC: { name: 'Mage’s Sigil ♣', desc: 'Beasts give +3 Valor. Curses give +3 Valor and cost 1 less to dispel.', base: 4, step: 2, suit: 'C' },
  sigilD: { name: 'Fighter’s Sigil ♦', desc: 'Weapons and fighters gain +1 power, which also counts against rivals.', base: 4, step: 2, suit: 'D' },
  sigilH: { name: 'Cleric’s Sigil ♥', desc: 'Potions and medics heal +2 more; wards gain +2. Afflictions hurt 1 less.', base: 4, step: 2, suit: 'H' },
  vigor: { name: 'Vigor', desc: '+2 max HP, and heal 2.', base: 5, step: 2 },
  footwork: { name: 'Footwork', desc: '+1 flee on every floor.', base: 8, step: 6, max: 2 },
};
