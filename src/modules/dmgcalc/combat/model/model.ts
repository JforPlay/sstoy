/**
 * Combat Model: Interfaces
 * Interfaces shared by the combat model modules
 */

import type {
  CombatConditionFacts,
  CombatCooldownChange,
  ResolvedCombatAttributes,
} from '../effects/effects';
import type { CombatAreaPosition, createCombatAreaGeometry } from '../weapons/area-geometry';
import type { CombatConditionContext } from '../effects/conditions';
import type { DiscEvent, DiscOnce } from '../records/runtime';
import type { CombatProcContext, CombatProcOnce } from '../effects/procs';
import type { RecordRuleBuffs } from '../records/light-rules';
import type {
  CombatAction,
  CombatRuntimeApi,
  CombatRuntimeState,
  RuntimeEvent,
} from '../engine/runtime';
import type { SupportAreaOptions, SupportCombatApi, SupportCombatHit } from '../characters/adapter';
import type { CombatHitDefinition, resolveCombatHit } from '../damage/hit';
import type { CompiledCombo } from '../engine/timeline';
import type { ExtractedCombatWeapon } from '../weapons/weapons';
import type { CharacterAdapter } from './adapters';
import type { BuiltInCharacters } from './built-in-characters';
import type { CombatModelSetup } from './setup';

export type State = CombatRuntimeState;

export type Api = CombatRuntimeApi;

export type ResolvedHit = ReturnType<typeof resolveCombatHit>;

export type CombatAreaGeometry = ReturnType<typeof createCombatAreaGeometry>;

export type OnceAttribute = { id: number; count: number; source: string };

/**
 * Adapter callbacks that take the adapter's state and return its next state.
 */
export type AdapterHook =
  | 'afterHit'
  | 'afterMinionHit'
  | 'areaEnd'
  | 'attacked'
  | 'beforeMark'
  | 'beforePartySettlement'
  | 'cast'
  | 'crit'
  | 'custom'
  | 'dropEnd'
  | 'end'
  | 'event'
  | 'gameplayTrigger'
  | 'mainHit'
  | 'markTriggered'
  | 'partyCrit'
  | 'partyHit'
  | 'partySkillCast'
  | 'partySkillChargeConsumed'
  | 'partyUltimateCast'
  | 'phase'
  | 'prepareHit'
  | 'prepareMinionHit'
  | 'preparePartyHit'
  | 'projectileEnd'
  | 'shieldChanged'
  | 'shot'
  | 'tick'
  | 'weaponBegin'
  | 'weaponEnd';

export type HookArguments<H extends AdapterHook> = Required<CharacterAdapter>[H] extends (
  state: any,
  api: any,
  ...rest: infer Rest
) => any
  ? Rest
  : never;

/**
 * One resolved hit on the boss, shared by every step of hit resolution.
 */
export interface HitScope {
  state: State;
  api: Api;
  event: RuntimeEvent;
  /** The actor, or "actor#entity" for a summon's hit. */
  attacker: string;
  definition: CombatHitDefinition;
  hit: ResolvedHit;
  info: SupportCombatHit;
  facts: CombatProcContext['facts'];
  conditions: () => CombatConditionContext;
}

export type EventHandler = (state: State, event: RuntimeEvent, api: Api) => void;

/**
 * Character whose rules are built into the model instead of an adapter. The
 * hooks concern the character's own hits and actions.
 */
export interface BuiltInCharacter {
  actor: string;
  actions(): CombatAction[];
  initialize(state: State, api: Api): void;
  /** Called for every party hit; returns the attributes that apply to this hit only. */
  beforeHit(scope: HitScope): OnceAttribute[];
  attacked?(scope: HitScope): void;
  afterHit(scope: HitScope): void;
  /** Named script event of the character's animation. */
  custom(state: State, api: Api, name: string, action?: string): void;
  comboFor?(state: State, action: CombatAction, attackSpeed: number): CompiledCombo;
  automatic?(state: State): string | null;
  canCast?(state: State, action: CombatAction): boolean;
  cast?(state: State, api: Api, action: CombatAction): void;
  /** Before and after the skill-end procs of the party. */
  actionEnding?(state: State, api: Api, action: CombatAction): void;
  actionEnded?(state: State, api: Api, action: CombatAction, interrupted: boolean): void;
  /** The windup of an action ended and its attack is released. */
  anticipationEnded?(state: State, action: string): void;
  events?: Record<string, EventHandler>;
}

export interface WeaponSpawnOptions extends SupportAreaOptions {
  /** Actor the area is centered on; the boss by default. */
  center?: string;
  travelDistance?: number;
  /** Thrown sword that flies back when Seina's returning-sword rule is active. */
  returningSword?: boolean;
}

/**
 * Fixed setup plus the rule modules. The modules call each other through this
 * object because buffs, procs, records and weapons are mutually recursive.
 */
export interface CombatModel extends CombatModelSetup {
  actions: CombatAction[];

  buffApi(state: State): RecordRuleBuffs;
  hasBuffTag(state: State, owner: string, tag: string): boolean;
  hasShield(state: State, owner: string): boolean;
  syncBossShield(state: State): void;
  addShield(
    state: State,
    id: number,
    owner: string,
    source: string,
    api?: Api,
    extraSeconds?: number,
  ): void;

  attributes(
    state: State,
    actor: string,
    damageType?: number,
    conditions?: CombatConditionFacts,
  ): ResolvedCombatAttributes;
  summonAttributes(
    state: State,
    key: string,
    damageType?: number,
    conditions?: CombatConditionFacts,
  ): ResolvedCombatAttributes;
  snapshotAttributes(
    state: State,
    owner: string,
    snapshot: ResolvedCombatAttributes,
    damageType: number,
    conditions: CombatConditionFacts,
  ): ResolvedCombatAttributes;
  attribute(state: State, actor: string, type: number): number;
  /** Cooldown changes of an actor, from its build and its active buffs. */
  cooldownChanges(state: State, actor: string): CombatCooldownChange[];

  proc(
    state: State,
    event: string,
    attacker?: string,
    tags?: number[],
    owner?: string,
    excludeOwner?: string,
    facts?: CombatProcContext['facts'],
  ): CombatProcOnce[];

  recordConditions(state: State, actor: string, event?: DiscEvent): CombatConditionContext;
  hitConditions(
    state: State,
    event: RuntimeEvent,
    hit: ResolvedHit,
    definition: CombatHitDefinition,
  ): CombatConditionContext;
  queueRecordEvent(state: State, event: DiscEvent): void;
  recordEvent(
    state: State,
    api: Api,
    event: DiscEvent,
  ): { once: DiscOnce[]; attributes: { id: number; target: string }[] };

  spawnWeapon(
    state: State,
    api: Api,
    actor: string,
    name: string,
    options?: WeaponSpawnOptions,
  ): number | undefined;
  cancelWeapon(state: State, api: Api, id: number): void;
  areaGeometry(weapon: ExtractedCombatWeapon, position: CombatAreaPosition): CombatAreaGeometry;
  finishDrop(state: State, api: Api, actor: string, data: NonNullable<RuntimeEvent['data']>): void;

  supportApi(state: State, api: Api, actor: string): SupportCombatApi;
  /** Run one adapter callback, if the actor has it, and store the returned state. */
  runHook<H extends AdapterHook>(
    state: State,
    api: Api,
    actor: string,
    hook: H,
    ...args: HookArguments<H>
  ): void;
  /** Run the callback on every party adapter that has it. */
  notifyAdapters<H extends AdapterHook>(
    state: State,
    api: Api,
    hook: H,
    ...args: HookArguments<H>
  ): void;
  characters: BuiltInCharacters;

  resolveHit(state: State, event: RuntimeEvent, api: Api): void;
  resolveAdapterMark(scope: HitScope): void;
  applyHitFeatures(state: State, event: RuntimeEvent): void;
  /** Whether an actor's element-mark trigger, tracked under a script key, is off cooldown. */
  markReady(state: State, key: string): boolean;
}
