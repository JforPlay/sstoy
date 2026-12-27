/**
 * Combat Model: Input Types
 * Tables and options needed to create a battle
 */

import type { CombatBuildTables } from '../build/build';
import type { CombatBuffDefinition } from '../effects/buffs';
import type { NativeRecordData } from '../records/runtime';
import type { CombatEffectMetadata, CombatEffectValue } from '../effects/effects';
import type { CombatHitDefinition } from '../damage/hit';
import type { CombatShieldValue } from '../effects/shields';
import type { CombatTimeline } from '../engine/timeline';
import type { ExtractedCombatWeapon } from '../weapons/weapons';
import type { ValueMetadata } from '../build/level-values';

export interface CharacterTimings {
  id: number;
  timelines: CombatTimeline[];
  weapons: ExtractedCombatWeapon[];
  entities?: { name: string; type: string; pathId: string; data: Record<string, any> }[];
  reloadClips?: { group: string; default: string; alternates: string[] }[];
  comboAliases: {
    tag: string;
    source?: string;
    group?: string;
    keys: number[];
    skillType: number;
    clips: string[];
    clipMode?: number;
    eventGroups?: string[];
  }[];
}

export interface CombatTables extends CombatBuildTables {
  recordRules?: Record<number, NativeRecordData>;
  characterDescs?: Record<number, { Tag?: number[] }>;
  actorScales?: Record<number, number>;
  skills: Record<number, any>;
  hits: Record<number, CombatHitDefinition>;
  buffDefinitions: Record<number, ValueMetadata>;
  buffValues: Record<number, CombatBuffDefinition>;
  effects: Record<number, CombatEffectMetadata>;
  effectValues: Record<number, CombatEffectValue>;
  onceDefinitions: Record<number, ValueMetadata>;
  onceValues: Record<number, Record<string, number>>;
  shieldDefinitions: Record<number, ValueMetadata>;
  shieldValues: Record<number, CombatShieldValue>;
  monsterAi?: Record<number, any>;
  monsterBranches?: Record<number, any>;
  parameters: Record<number, ValueMetadata>;
  parameterValues: Record<number, { CommonData: number }>;
  config: Record<string, { Value: string }>;
  attributeLimits: Record<number, any>;
  attributeSetLimits: Record<number, any>;
  timings: { rules: Record<string, number>; characters: CharacterTimings[] };
  bossTables: Record<string, any>;
}

export interface CombatOptions {
  boss: number;
  distance: number;
  cinematics: boolean;
  actorLevels?: number[];
  skillLevels?: number[];
  randomSeed?: number;
  searchDepth?: 'standard' | 'deep';
  diagnostics?: boolean;
}
