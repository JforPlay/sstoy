import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRaidBossState, damageRaidBoss, raidAbilityHit, raidBossProfile, raidAbilityMark, initializeRaidAbility, syncRaidAbilityShield } from '../core/combat-boss';
import { readCombatAttribute } from '../core/combat-attributes';
import { addCombatBuff, combatBuffCount, type CombatBuffState } from '../core/combat-buffs';
const read = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'));
const tables = { levels: read('ScoreBossLevel'), monsters: read('Monster'), adjustments: read('MonsterValueTempleteAdjust'), templates: read('MonsterValueTemplete'),
  contacts: read('MonsterAttributeContact'), modifications: read('MonsterValueTempleteModify'), scoreSwitches: read('ScoreGetSwitch') };
const rules = read('CombatTimings').rules;
const emptyBuffs = { add() {}, remove() {}, count() { return 0; } };
describe('example raid boss profiles', () => {
  it('loads December profiles and dispatches shield and role-based buffs', () => {
    const hazana = raidBossProfile(30, tables, rules), awakener = raidBossProfile(31, tables, rules);
    expect(hazana.weakElements).toEqual([2, 5]);
    expect(awakener.weakElements).toEqual([3, 4]);
    expect(createRaidBossState(hazana).hp).toBeGreaterThan(0);
    const active = new Map<number, number>();
    const buffs = {
      add(_owner: string, id: number) { active.set(id, (active.get(id) ?? 0) + 1); },
      remove(_owner: string, id: number) { active.delete(id); },
      count(_owner: string, id: number) { return active.get(id) ?? 0; }
    };
    syncRaidAbilityShield(hazana, true, buffs);
    syncRaidAbilityShield(hazana, true, buffs);
    expect([...active]).toEqual([[631029010, 1]]);
    syncRaidAbilityShield(hazana, false, buffs);
    expect([...active]).toEqual([[631029020, 1]]);
    const state = createRaidBossState(awakener);
    raidAbilityHit(state, awakener, 1, 0, buffs, 'main');
    raidAbilityHit(state, awakener, 2, 1, buffs, 'support');
    expect([...active.keys()]).toEqual([631029020, 631030010, 631030020]);
    expect(read('Effect')[631030020].TriggerParam1).toBe('1');
    expect(read('BuffValue')[631029020].Time).toBe(60000);
  });
  it('caps the Baron mark debuff at five stacks and refreshes its three-second timer', () => {
    const definition = read('BuffValue')[631027010];
    expect(definition.Time).toBe(30000);
    expect(definition.LaminatedNum).toBe(5);
    let state: CombatBuffState = {};
    for (let index = 0; index < 8; index++) state = addCombatBuff(state, definition, 'boss', '139', index / 10);
    expect(combatBuffCount(state, 'boss', 631027010, .7)).toBe(5);
    expect(combatBuffCount(state, 'boss', 631027010, 3.69)).toBe(5);
    expect(combatBuffCount(state, 'boss', 631027010, 3.7)).toBe(0);
  });
  it('uses November conversion and dispatches the two new season mechanics', () => {
    const baron = raidBossProfile(28, tables, rules), beauty = raidBossProfile(29, tables, rules);
    expect(baron.switchRate).toBe(27000);
    expect(beauty.switchRate).toBe(27000);
    const added: number[] = [];
    const buffs = { ...emptyBuffs, add(_owner: string, id: number) { added.push(id); } };
    initializeRaidAbility(baron, '162', buffs);
    expect(added).toEqual([631027020, 631027030]);
    raidAbilityMark(baron, '162', buffs);
    expect(added.at(-1)).toBe(631027010);
    raidAbilityHit(createRaidBossState(beauty), beauty, 3, 1, buffs);
    expect(added.at(-1)).toBe(631028010);
    raidAbilityHit(createRaidBossState(beauty), beauty, 2, 2, buffs);
    expect(added.at(-1)).toBe(631028020);
  });
  it('resolves the two distinct resistance profiles and real score conversion', () => {
    const crab = raidBossProfile(26, tables, rules), shark = raidBossProfile(27, tables, rules);
    expect(readCombatAttribute(crab.base, 15, {}, false)).toBe(750);
    expect(readCombatAttribute(shark.base, 15, {}, false)).toBe(250);
    expect(crab.switchRate).toBe(25000);
    expect(shark.ability).toBe(100024);
  });
  it('carries a single overkill hit through multiple growing HP bars without discarding damage', () => {
    const profile = raidBossProfile(27, tables, rules);
    const original = createRaidBossState(profile);
    const amount = 2111509 + 2322660 + 100;
    const state = damageRaidBoss(original, profile, amount, 1, 0, emptyBuffs);
    expect(state.level).toBe(3);
    expect(state.maxHp).toBe(2533811);
    expect(state.hp).toBe(2533711);
    expect(state.damage).toBe(amount);
    expect(original.level).toBe(1);
  });
  it('shark debuff needs three mark hits within five seconds and has a strict fifteen-second cooldown', () => {
    const profile = raidBossProfile(27, tables, rules);
    const added: number[] = [];
    const buffs = { ...emptyBuffs, add(_owner: string, id: number) { added.push(id); } };
    let state = createRaidBossState(profile);
    for (const time of [1, 3, 5]) state = raidAbilityHit(state, profile, 5, time, buffs);
    expect(added).toEqual([631025030]);
    for (const time of [6, 7, 8, 20]) state = raidAbilityHit(state, profile, 5, time, buffs);
    expect(added).toHaveLength(1);
    for (const time of [20.01, 21, 22]) state = raidAbilityHit(state, profile, 5, time, buffs);
    expect(added).toHaveLength(2);
  });
});
