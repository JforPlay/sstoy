/** Named values of the game enums and IDs shared by the combat engine. */

/**
 * elementType, also stored as EET on characters and monsters.
 */
export const ELEMENT = { water: 1, fire: 2, earth: 3, wind: 4, light: 5, dark: 6 } as const;

/**
 * Buff-tag names of the elements, indexed by ELEMENT.
 */
export const ELEMENT_TAGS: Record<number, string> = {
  1: 'Water',
  2: 'Fire',
  3: 'Earth',
  4: 'Wind',
  5: 'Light',
  6: 'Dark',
};

/**
 * effectAttributeType entries the engine reads directly.
 */
export const ATTRIBUTE = {
  attack: 1,
  maxHp: 3,
  maxToughness: 42,
  toughnessDamage: 43,
  attackSpeed: 47,
} as const;

/**
 * effectType entries that change something other than a hit's attributes.
 */
export const EFFECT_TYPE = { cooldown: 3, playerAttribute: 37 } as const;

/**
 * Skill feature flags carried by every combat action.
 */
export const ACTION_FLAG = { normal: 2, skill: 4, dodge: 16, ultimate: 32, automatic: 64 } as const;

/**
 * Buff changes a hit applies on contact.
 */
export const HIT_FEATURE = {
  addToSelf: 0x10,
  addToTarget: 0x20,
  removeFromSelf: 0x40,
  removeFromTarget: 0x80,
} as const;

/**
 * Animation event types of a combo timeline.
 */
export const COMBO_EVENT = {
  custom: 0,
  hit: 1,
  projectile: 2,
  buff: 3,
  area: 5,
  shield: 7,
  gameplayTrigger: 20,
} as const;

/**
 * Element marks on the boss that a second hit can trigger.
 */
export const MARK_BUFF = { fire: 1011, light: 3011, lightSecond: 3012 } as const;

/**
 * Characters whose rules live outside the adapter registry.
 */
export const CHARACTER = {
  kohaku: 103,
  tilia: 107,
  kasimira: 108,
  hotaru: 115,
  gray: 149,
  seina: 162,
} as const;
