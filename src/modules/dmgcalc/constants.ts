/**
 * Constants for Damage Calculator module
 */

/** Actual record breakthroughs. The separate record-builder's melody levels
 * are 1–6; calculator breakthroughs and DiscExtraAttribute.Break are 0–5. */
export const DISC_MAX_LIMIT_BREAK = 5;
export const SKILL_BASE_MAX_LEVEL = 10;
export function normalizeBaseSkillLevel(value:number):number {
  return Number.isFinite(value)?Math.max(1,Math.min(SKILL_BASE_MAX_LEVEL,Math.trunc(value))):1;
}
export function normalizeDiscLimitBreak(value:number):number {
  return Number.isFinite(value)?Math.max(0,Math.min(DISC_MAX_LIMIT_BREAK,Math.trunc(value))):0;
}

// =============================================================================
// STAT CATEGORIES
// =============================================================================

/**
 * Stat categories for organized display
 * Keys match Attribute data file keys (mixed case)
 */
export const STAT_CATEGORIES = {
  core: ['Atk', 'CritRate', 'CritPower'],
  offense: ['HitRate', 'StrikeRate', 'RuptureRate', 'Penetrate', 'DefIgnore'],
  critRate: ['NORMALCRITRATE', 'SKILLCRITRATE', 'ULTRACRITRATE', 'OTHERCRITRATE', 'MARKCRITRATE', 'SUMMONCRITRATE', 'PROJECTILECRITRATE'],
  elemental: ['WEE', 'FEE', 'SEE', 'AEE', 'LEE', 'DEE'],
  penetration: ['WEP', 'FEP', 'SEP', 'AEP', 'LEP', 'DEP'],
  resistIgnore: ['WEI', 'FEI', 'SEI', 'AEI', 'LEI', 'DEI'],
  damage: [
    'NORMALDMG', 'SKILLDMG', 'ULTRADMG', 'OTHERDMG',
    'MARKDMG', 'SUMMONDMG', 'PROJECTILEDMG',
    'NORMALCRITPOWER', 'SKILLCRITPOWER', 'ULTRACRITPOWER',
    'OTHERCRITPOWER', 'MARKCRITPOWER', 'SUMMONCRITPOWER', 'PROJECTILECRITPOWER'
  ],
  receivedDmg: [
    'RCDNORMALDMG', 'RCDSKILLDMG', 'RCDULTRADMG', 'RCDOTHERDMG',
    'RCDMARKDMG', 'RCDSUMMONDMG', 'RCDPROJECTILEDMG',
    'WEERCD', 'FEERCD', 'SEERCD', 'AEERCD', 'LEERCD', 'DEERCD',
    'GENDMGRCD'
  ],
  special: [
    'EnergyEfficiency', 'AbnormalMastery', 'Intensity',
    'GENDMG', 'DMGPLUS', 'FINALDMG', 'FINALDMGPLUS'
  ]
} as const;

// =============================================================================
// LEVEL PHASE MAPPING
// =============================================================================

/**
 * Maps level phase (0-8) to actual character level
 */
export const PHASE_TO_LEVEL = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90] as const;

// =============================================================================
// DAMAGE TYPE MAPPINGS (from decompiled formula analysis)
// =============================================================================

/**
 * Maps damageType enum to damage bonus stat keys
 * Based on GameEnums.damageType → effectAttributeType mapping
 */
export const DAMAGE_TYPE_TO_BONUS_STAT: Record<number, string> = {
  1: 'NORMALDMG',      // NORMAL → ID 56
  2: 'SKILLDMG',       // SKILL → ID 57
  3: 'ULTRADMG',       // ULTIMATE → ID 58
  4: 'OTHERDMG',       // OTHER → ID 59
  5: 'MARKDMG',        // MARK → ID 64
  6: 'PROJECTILEDMG',  // PROJECTILE → ID 68
  7: 'SUMMONDMG'       // SUMMON → ID 66
};

/**
 * Maps damageType enum to crit power stat keys
 * Based on GameEnums.damageType → effectAttributeType mapping
 */
export const DAMAGE_TYPE_TO_CRIT_STAT: Record<number, string> = {
  1: 'NORMALCRITPOWER',      // NORMAL → ID 77
  2: 'SKILLCRITPOWER',       // SKILL → ID 78
  3: 'ULTRACRITPOWER',       // ULTIMATE → ID 79
  4: 'OTHERCRITPOWER',       // OTHER → ID 83
  5: 'MARKCRITPOWER',        // MARK → ID 80
  6: 'PROJECTILECRITPOWER',  // PROJECTILE → ID 82
  7: 'SUMMONCRITPOWER'       // SUMMON → ID 81
};

export const DAMAGE_TYPE_TO_CRIT_RATE_STAT: Record<number, string> = {
  1: 'NORMALCRITRATE', 2: 'SKILLCRITRATE', 3: 'ULTRACRITRATE',
  4: 'OTHERCRITRATE', 5: 'MARKCRITRATE', 6: 'PROJECTILECRITRATE', 7: 'SUMMONCRITRATE'
};

/**
 * Maps damageType enum to damage taken stat keys (for enemy system)
 * Based on GameEnums.damageType → effectAttributeType mapping
 */
export const DAMAGE_TYPE_TO_TAKEN_STAT: Record<number, string> = {
  1: 'RCDNORMALDMG',      // NORMAL → ID 60
  2: 'RCDSKILLDMG',       // SKILL → ID 61
  3: 'RCDULTRADMG',       // ULTIMATE → ID 62
  4: 'RCDOTHERDMG',       // OTHER → ID 63
  5: 'RCDMARKDMG',        // MARK → ID 65
  6: 'RCDPROJECTILEDMG',  // PROJECTILE → ID 69
  7: 'RCDSUMMONDMG'       // SUMMON → ID 67
};

// =============================================================================
// ELEMENT TYPE MAPPINGS
// =============================================================================

/**
 * Maps elementType enum to element efficiency stat keys
 */
export const ELEMENT_TYPE_TO_STAT: Record<number, string> = {
  1: 'WEE',  // Water (물)
  2: 'FEE',  // Fire (불)
  3: 'SEE',  // Earth (땅)
  4: 'AEE',  // Wind (바람)
  5: 'LEE',  // Light (빛)
  6: 'DEE'   // Dark (어둠)
};

/** Maps element type to received element damage stat key */
export const ELEMENT_TYPE_TO_TAKEN: Record<number, string> = {
  1: 'WEERCD', 2: 'FEERCD', 3: 'SEERCD', 4: 'AEERCD', 5: 'LEERCD', 6: 'DEERCD'
};

/** Maps element type to penetration stat key */
export const ELEMENT_TYPE_TO_PEN: Record<number, string> = {
  1: 'WEP', 2: 'FEP', 3: 'SEP', 4: 'AEP', 5: 'LEP', 6: 'DEP'
};

/** Maps element type to resistance ignore stat key */
export const ELEMENT_TYPE_TO_IGNORE: Record<number, string> = {
  1: 'WEI', 2: 'FEI', 3: 'SEI', 4: 'AEI', 5: 'LEI', 6: 'DEI'
};

// =============================================================================
// SKILL TYPE MAPPINGS
// =============================================================================

/**
 * Skill type display colors
 */
export const SKILL_COLORS = {
  normalAtk: '#3b82f6',   // Blue
  skill: '#8b5cf6',       // Purple
  ultimate: '#ec4899'     // Pink
} as const;


// =============================================================================
// FORMULA CONSTANTS (from decompiled analysis)
// =============================================================================

 // per-10000 format
