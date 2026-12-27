/**
 * Character Registry
 * Register the main, support and breakthrough rules of new characters here
 */

import type { CombatProcRule } from '../effects/procs';
import type { SupportCombatAdapter } from './adapter';
import { kohakuBreakthroughRules } from './103-kohaku/breakthrough';
import { tiliaBreakthroughRules } from './107-tilia/breakthrough';
import { kasimiraBreakthroughRules } from './108-kasimira/breakthrough';
import { character110BreakthroughRules } from './110-firenze/breakthrough';
import { createMain110 } from './110-firenze/main';
import { character111BreakthroughRules } from './111-ayame/breakthrough';
import { createMain111 } from './111-ayame/main';
import { character112BreakthroughRules } from './112-seina/breakthrough';
import { createSupport112 } from './112-seina/support';
import { character113BreakthroughRules } from './113-shimiao/breakthrough';
import { createMain113 } from './113-shimiao/main';
import { character114BreakthroughRules } from './114-chaton/breakthrough';
import { createMain114 } from './114-chaton/main';
import { hotaruBreakthroughRules } from './115-hotaru/breakthrough';
import { character116BreakthroughRules } from './116-reisen/breakthrough';
import { createSupport116 } from './116-reisen/support';
import { character117BreakthroughRules } from './117-jinglin/breakthrough';
import { createSupport117 } from './117-jinglin/support';
import { character118BreakthroughRules } from './118-coronis/breakthrough';
import { createSupport118 } from './118-coronis/support';
import { character119BreakthroughRules } from './119-nanoha/breakthrough';
import { createMain119 } from './119-nanoha/main';
import { character120BreakthroughRules } from './120-canace/breakthrough';
import { createSupport120 } from './120-canace/support';
import { character121BreakthroughRules } from './121-kaede/breakthrough';
import { createMain121 } from './121-kaede/main';
import { createSupport121 } from './121-kaede/support';
import { character123BreakthroughRules } from './123-anz/breakthrough';
import { createSupport123 } from './123-anz/support';
import { character125BreakthroughRules } from './125-freesia/breakthrough';
import { createSupport125 } from './125-freesia/support';
import { character126BreakthroughRules } from './126-flora/breakthrough';
import { createSupport126 } from './126-flora/support';
import { character127BreakthroughRules } from './127-teresa/breakthrough';
import { createSupport127 } from './127-teresa/support';
import { character130BreakthroughRules } from './130-tona/breakthrough';
import { createSupport130 } from './130-tona/support';
import { character132BreakthroughRules } from './132-minerva/breakthrough';
import { createMain132 } from './132-minerva/main';
import { createSupport132 } from './132-minerva/support';
import { character133BreakthroughRules } from './133-natsuka/breakthrough';
import { createMain133 } from './133-natsuka/main';
import { createSupport133 } from './133-natsuka/support';
import { character134BreakthroughRules } from './134-fuyuka/breakthrough';
import { createMain134 } from './134-fuyuka/main';
import { createSupport134 } from './134-fuyuka/support';
import { character135BreakthroughRules } from './135-misty/breakthrough';
import { createSupport135 } from './135-misty/support';
import { character137BreakthroughRules } from './137-eleanor/breakthrough';
import { createMain137 } from './137-eleanor/main';
import { createSupport137 } from './137-eleanor/support';
import { character139BreakthroughRules } from './139-eli/breakthrough';
import { createMain139 } from './139-eli/main';
import { createSupport139 } from './139-eli/support';
import { character140BreakthroughRules } from './140-sparkle/breakthrough';
import { createMain140 } from './140-sparkle/main';
import { createSupport140 } from './140-sparkle/support';
import { character141BreakthroughRules } from './141-chixia/breakthrough';
import { createSupport141 } from './141-chixia/support';
import { character142BreakthroughRules } from './142-cosette/breakthrough';
import { createSupport142 } from './142-cosette/support';
import { character143BreakthroughRules } from './143-wraith/breakthrough';
import { createMain143 } from './143-wraith/main';
import { createSupport143 } from './143-wraith/support';
import { character144BreakthroughRules } from './144-chitose/breakthrough';
import { createMain144 } from './144-chitose/main';
import { character145BreakthroughRules } from './145-otoha/breakthrough';
import { createMain145 } from './145-otoha/main';
import { createSupport145 } from './145-otoha/support';
import { character147BreakthroughRules } from './147-caramel/breakthrough';
import { createSupport147 } from './147-caramel/support';
import { grayBreakthroughRules } from './149-gray/breakthrough';
import { createMain149 } from './149-gray/main';
import { character150BreakthroughRules } from './150-laru/breakthrough';
import { createMain150 } from './150-laru/main';
import { character155BreakthroughRules } from './155-shia/breakthrough';
import { createMain155 } from './155-shia/main';
import { character156BreakthroughRules } from './156-nazuna/breakthrough';
import { createMain156 } from './156-nazuna/main';
import { createSupport156 } from './156-nazuna/support';
import { character157BreakthroughRules } from './157-karin/breakthrough';
import { createMain157 } from './157-karin/main';
import { createSupport157 } from './157-karin/support';
import { character158BreakthroughRules } from './158-laru-eve/breakthrough';
import { createSupport158 } from './158-laru-eve/support';
import { character159BreakthroughRules } from './159-coronis-newyear/breakthrough';
import { createSupport159 } from './159-coronis-newyear/support';
import { character160BreakthroughRules } from './160-willow-summer/breakthrough';
import { createSupport160 } from './160-willow-summer/support';
import { character161BreakthroughRules } from './161-suguha/breakthrough';
import { createSupport161 } from './161-suguha/support';
import { character162BreakthroughRules } from './162-seina-origin/breakthrough';
import { createSupport162 } from './162-seina-origin/support';
import { character166BreakthroughRules } from './166-nazuna-eve/breakthrough';
import { createMain166 } from './166-nazuna-eve/main';
import { createSupport166 } from './166-nazuna-eve/support';

// =============================================================================
// TYPES
// =============================================================================

export interface SupportFactoryContext {
  parameter: (id: number) => number;
  breakthrough: number;
  glimmerId: number;
  partyElements?: number[];
}

export interface MainFactoryContext extends SupportFactoryContext {
  ammo?: number;
  skillCooldown: (id: number) => number;
}

// =============================================================================
// CONSTANTS
// =============================================================================

export const combatSupportFactories: Record<
  number,
  (
    potentials: Record<number, number>,
    context: SupportFactoryContext,
  ) => SupportCombatAdapter<Record<string, unknown>>
> = {
  161: createSupport161,
  121: createSupport121,
  166: createSupport166,
  112: createSupport112,
  116: createSupport116,
  117: createSupport117,
  118: createSupport118,
  120: createSupport120,
  123: createSupport123,
  125: createSupport125,
  126: createSupport126,
  127: createSupport127,
  130: createSupport130,
  158: createSupport158,
  160: createSupport160,
  132: createSupport132,
  133: createSupport133,
  134: createSupport134,
  135: createSupport135,
  137: createSupport137,
  139: createSupport139,
  140: createSupport140,
  141: createSupport141,
  142: createSupport142,
  143: createSupport143,
  145: createSupport145,
  147: createSupport147,
  156: createSupport156,
  157: createSupport157,
  159: createSupport159,
  162: createSupport162,
};

export const legacyCombatSupports: readonly number[] = [107, 108, 115, 149];

export const combatMainFactories: Record<
  number,
  (
    potentials: Record<number, number>,
    context: MainFactoryContext,
  ) => SupportCombatAdapter<Record<string, unknown>>
> = {
  110: createMain110,
  111: createMain111,
  113: createMain113,
  114: createMain114,
  119: createMain119,
  121: createMain121,
  132: createMain132,
  133: createMain133,
  134: createMain134,
  137: createMain137,
  139: createMain139,
  140: createMain140,
  143: createMain143,
  144: createMain144,
  145: createMain145,
  149: createMain149,
  150: createMain150,
  155: createMain155,
  156: createMain156,
  157: createMain157,
  166: createMain166,
};

export const connectedCombatMains: readonly number[] = [
  103,
  162,
  ...Object.keys(combatMainFactories).map(Number),
].sort((a, b) => a - b);

export const connectedCombatSupports: readonly number[] = [
  ...legacyCombatSupports,
  ...Object.keys(combatSupportFactories).map(Number),
].sort((a, b) => a - b);

/**
 * Registry presence means a reviewed proc mapping, not a complete casting,
 * resource, movement, summon or potential adapter for that character.
 */
export const reviewedBreakthroughRules: Readonly<Record<number, readonly CombatProcRule[]>> = {
  103: kohakuBreakthroughRules,
  107: tiliaBreakthroughRules,
  108: kasimiraBreakthroughRules,
  110: character110BreakthroughRules,
  111: character111BreakthroughRules,
  112: character112BreakthroughRules,
  113: character113BreakthroughRules,
  114: character114BreakthroughRules,
  115: hotaruBreakthroughRules,
  116: character116BreakthroughRules,
  117: character117BreakthroughRules,
  118: character118BreakthroughRules,
  119: character119BreakthroughRules,
  120: character120BreakthroughRules,
  121: character121BreakthroughRules,
  123: character123BreakthroughRules,
  125: character125BreakthroughRules,
  126: character126BreakthroughRules,
  127: character127BreakthroughRules,
  130: character130BreakthroughRules,
  132: character132BreakthroughRules,
  133: character133BreakthroughRules,
  134: character134BreakthroughRules,
  135: character135BreakthroughRules,
  137: character137BreakthroughRules,
  139: character139BreakthroughRules,
  140: character140BreakthroughRules,
  141: character141BreakthroughRules,
  142: character142BreakthroughRules,
  143: character143BreakthroughRules,
  144: character144BreakthroughRules,
  145: character145BreakthroughRules,
  147: character147BreakthroughRules,
  149: grayBreakthroughRules,
  150: character150BreakthroughRules,
  155: character155BreakthroughRules,
  156: character156BreakthroughRules,
  157: character157BreakthroughRules,
  158: character158BreakthroughRules,
  159: character159BreakthroughRules,
  160: character160BreakthroughRules,
  161: character161BreakthroughRules,
  162: character162BreakthroughRules,
  166: character166BreakthroughRules,
};
