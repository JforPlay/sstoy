import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {loadExampleCombatTables} from '../core/combat-data';
import {createExampleCombatModel} from '../core/combat-example-model';
import {createCombatRuntime} from '../core/combat-runtime';
import {makeCyclePolicy} from '../core/combat-optimizer';
import {evaluateCombatPolicies} from '../core/combat-policy-search';
import {connectedCombatMains,connectedCombatSupports} from '../core/combat-adapter-registry';
import type {LiveCombatInput} from '../core/combat-live-build';

const fixture=JSON.parse(readFileSync('public/guides/rotation-example.json','utf8'));
const tables=await loadExampleCombatTables(async name=>JSON.parse(readFileSync(`public/data/${name}.json`,'utf8')),[...connectedCombatMains,...connectedCombatSupports]);
const config={hotaruHold:0,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:false};
describe('all connected character cancellation audit',()=>{
  for(const role of ['main','support'] as const)for(const id of role==='main'?connectedCombatMains:connectedCombatSupports){
    it(`${id} ${role}: runs the shared complete-release strategy without a party-specific handler`,()=>{
      const party=role==='main'?[id,...[134,140,115].filter(other=>other!==id).slice(0,2)]:[id===162?103:162,id,id===107?115:107];
      const pool=tables.potentialPools[id]!;
      const ids=role==='main'?[...pool.MasterSpecificPotentialIds,...pool.MasterNormalPotentialIds,...pool.CommonPotentialIds]:[...pool.AssistSpecificPotentialIds,...pool.AssistNormalPotentialIds,...pool.CommonPotentialIds];
      const potentials=Object.fromEntries(ids.map(potential=>[potential,Math.min(6,tables.potentials[potential]!.MaxLevel??1)]));
      if(id===133&&role==='main')delete potentials[513303];
      if(id===117&&role==='support')delete potentials[511723];
      if(id===149&&role==='support')delete potentials[514923];
      const live:LiveCombatInput={actors:party.map(actor=>({id:actor,level:90,ascension:8,limitBreak:5,potentials:actor===id?potentials:{},skillSlots:{2:8,4:8,5:8}})),records:fixture.records,notes:{},badgeOptions:Array.from({length:9},()=>[0,0,0,0])};
      const profile=createExampleCombatModel({...fixture,live},tables,{boss:29,distance:2,cinematics:false});
      const model=createCombatRuntime({...profile.scenario,completeAttackEvents:true,recordActions:true});
      const [result]=evaluateCombatPolicies(model,[makeCyclePolicy({...config,completeAttackEvents:true},String(party[0]),party.slice(1).map(String))],30,60,profile.boss.switchRate);
      expect(result!.state.tick).toBe(1800);
      expect(result!.damage).toBeGreaterThan(0);
      for(const actor of party){
        expect(profile.scenario.actions.some(action=>action.actor===String(actor)&&action.flag===4&&(result!.state.counts[action.id]??0)>0),`${actor} skill`).toBe(true);
        expect(result!.state.sp.ledger.pools[String(actor)]!.value).toBeGreaterThanOrEqual(0);
      }
    },60000);
    it(`${id} ${role}: preserves the first normal release`,()=>{
      const party=role==='main'?[id,...[134,140,115].filter(other=>other!==id).slice(0,2)]:[id===162?103:162,id,id===107?115:107];
      const pool=tables.potentialPools[id]!;
      const ids=role==='main'?[...pool.MasterSpecificPotentialIds,...pool.MasterNormalPotentialIds,...pool.CommonPotentialIds]:[...pool.AssistSpecificPotentialIds,...pool.AssistNormalPotentialIds,...pool.CommonPotentialIds];
      for(const {full,cinematics} of [{full:false,cinematics:true},{full:true,cinematics:true},{full:true,cinematics:false}]){
        const potentials=full?Object.fromEntries(ids.map(potential=>[potential,Math.min(6,tables.potentials[potential]!.MaxLevel??1)])):{};
        if(id===133&&role==='main')delete potentials[513303];
        if(id===117&&role==='support')delete potentials[511723];
        if(id===149&&role==='support')delete potentials[514923];
        const live:LiveCombatInput={actors:party.map(actor=>({id:actor,level:90,ascension:8,limitBreak:full?5:0,potentials:actor===id?potentials:{},skillSlots:{2:8,4:8,5:8}})),records:fixture.records,notes:{},badgeOptions:Array.from({length:9},()=>[0,0,0,0])};
        const profile=createExampleCombatModel({...fixture,live},tables,{boss:29,distance:2,cinematics});
        const model=createCombatRuntime({...profile.scenario,recordActions:true});
        const [result]=evaluateCombatPolicies(model,[makeCyclePolicy(config,String(party[0]),party.slice(1).map(String))],180,60,profile.boss.switchRate);
        expect(result!.damage).toBeGreaterThan(0);
        for(const actor of party)expect(profile.scenario.actions.some(action=>action.actor===String(actor)&&action.flag===4&&(result!.state.counts[action.id]??0)>0),`${id} ${role}: ${actor} skill, full=${full}`).toBe(true);
        const lost=(result!.state.actionLog??[]).filter(row=>row.automatic&&row.flag===2&&row.endReason==='before-attack-cancel');
        expect(lost.map(row=>({action:row.action,time:row.time,duration:row.end-row.time})),`${id} ${role}, full=${full}, cinematics=${cinematics}`).toEqual([]);
      }
    },60000);
  }
});
