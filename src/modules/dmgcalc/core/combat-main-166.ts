import {combatTagHash as hash} from './combat-tags';
import {combatFixed} from './combat-weapons';
import type {SupportCombatAdapter,SupportCombatApi} from './combat-support-adapter';
import type {MainFactoryContext} from './combat-adapter-registry';

/** Nazuna (Eve) (166) main. Source: AIScript.Character._16601 (Config,
 * ParallelScript, ParallelScript_MainControl, CreamShoot, Action,
 * SkillScript_NormalAttack, SkillScript_Skill, SkillScript_Ultra, WindMarkUtil). */
export const T166={
  WIND_TRIGGER:hash('166WindTagTrigger'),NORMAL:hash('166NrmAtk'),BELL:hash('166MainSkillBell'),FALL:hash('166QiEFall'),
  FLY:hash('166QiEFly'),SHARK:hash('166QiE'),CAKE_CLAMP:hash('P3CakeAtk'),ULTRA:hash('166Ultra'),P6P10:hash('166P6P10'),P3:hash('166P3'),
};
const WIND=4,BALANCE=2,SUPPORT=3,FPS=60;
export const CAKE_BUFF=16600013,CAKE_BUFF_P3=16603011;
const CREAM=['Bullet_166_Ultra_CreamBullet_NaiYou1','Bullet_166_Ultra_CreamBullet_NaiYou2','Bullet_166_Ultra_CreamBullet_NaiYou3'];
const STRAWBERRY=['Bullet_166_Ultra_CreamBullet_CaoMei1','Bullet_166_Ultra_CreamBullet_CaoMei2','Bullet_166_Ultra_CreamBullet_CaoMei3'];

/** ParallelBase.CheckPerkCd: the first check passes, later ones need more
 * than `seconds` since the last success. */
export function perkReady166(cd:Record<string,number>,api:SupportCombatApi,key:string,seconds:number){
  const last=cd[key];
  if(seconds>0&&last!==undefined&&!(api.time-last>seconds+1e-9))return false;
  cd[key]=api.time;return true;
}
/** AIBase.CheckProbability: TSRandom.Range(0,100) < value. */
export const chance166=(api:SupportCombatApi,percent:number)=>Math.floor(api.randomPercent())<percent;

export interface Cream166State {nextVolley:number|null;creamBag:number[];strawberryBag:number[]}
export const initialCream166=():Cream166State=>({nextVolley:null,creamBag:[],strawberryBag:[]});
/** CreamShoot.CakeTimeAlive: the controlled member holds either cake buff. */
export const cakeAlive166=(api:SupportCombatApi)=>api.buffs.count(api.main,CAKE_BUFF)>0||api.buffs.count(api.main,CAKE_BUFF_P3)>0;
/** CreamShoot.NextFromBag: a shuffled bag of the three aliases. */
function nextFromBag(api:SupportCombatApi,bag:number[]):{bag:number[];index:number}{
  if(!bag.length){
    const order=[0,1,2];
    for(let n=order.length-1;n>0;n--){const pick=Math.floor(api.randomPercent()/100*(n+1));[order[n],order[pick]]=[order[pick]!,order[n]!];}
    bag=order;
  }
  return {bag:bag.slice(1),index:bag[0]!};
}
function bezierFlight(api:SupportCombatApi,name:string){
  const data=api.weaponData!(name,'AdventureBezierBullet'),tick=(seconds:number)=>Math.ceil(seconds*FPS-1e-9)/FPS;
  return Math.max(1/FPS,tick(combatFixed(data.delayMove)))+tick(combatFixed(data.flyTime));
}
/** CreamShoot.DoFire: while cake time is alive a volley fires every 0.5s;
 * the timer restarts full when it is not. Every bullet lands within 2m of
 * the boss surface and its finish area (radius 3/4) covers the boss. */
export function tickCream166<S extends Cream166State>(s:S,api:SupportCombatApi,extraBullet:boolean,p41:boolean):S{
  if(!cakeAlive166(api))return s.nextVolley===null?s:{...s,nextVolley:null};
  const next=s.nextVolley ?? api.time;
  if(api.time+1e-9<next)return s.nextVolley===null?{...s,nextVolley:next}:s;
  let {creamBag,strawberryBag}=s;
  for(let index=0;index<(extraBullet?3:2);index++){
    const odd=index%2!==0,picked=nextFromBag(api,odd?strawberryBag:creamBag);
    if(odd)strawberryBag=picked.bag;else creamBag=picked.bag;
    const bullet=(odd?STRAWBERRY:CREAM)[picked.index]!;
    const area=`AreaEffect_166_Ultra_CreamBoom_${odd?'CaoMei':'NaiYou'}${p41?'_P41':''}`;
    api.schedule('cream-land',bezierFlight(api,bullet),{area});
  }
  return {...s,nextVolley:next+.5,creamBag,strawberryBag};
}
/** ParallelScript.DelayAddCakeBuff: 2s after 166_Ultra_Cake. */
export const cakeBuff166=(api:SupportCombatApi,p3:boolean)=>api.buffs.add(api.main,p3?CAKE_BUFF_P3:CAKE_BUFF,api.actor);
/** WindMarkUtil.TryTrigger on every own 166WindTagTrigger hit. */
export const windMark166=(tags:number[])=>tags.includes(T166.WIND_TRIGGER)?{element:WIND,variant:2 as const,area:'AreaEffect_166_WindTrigger_Flower'}:null;

interface Nazuna166State extends Cream166State,Record<string,unknown>{
  stage:number;lastNormal:number;generation:number;cd:Record<string,number>;creamHits:number;
  p9Ready:number;buff9:boolean;buff42:boolean;p42Next:number;buff4:boolean;assistResident:boolean;
}
export function createMain166(potentials:Record<number,number>,context:MainFactoryContext):SupportCombatAdapter<Nazuna166State>{
  const has=(n:number)=>Boolean(potentials[516600+n]);
  // SkillScript_Skill: 3s loop, a volley every 0.5s; P1 +4.5s and 35% shorter interval.
  const interval=has(1)?.5*(1-35/100):.5,loop=has(1)?3+4.5:3,volleys=Math.ceil(loop/interval-1e-9);
  const bells=has(2)?3:2;
  /** Try05FlyShark: P5 shoots a flying shark at the target. */
  function flyShark(s:Nazuna166State,api:SupportCombatApi){
    if(!has(5))return;
    const percent=api.parameter(context.breakthrough>=1?16696111:16605011);
    if(chance166(api,percent)&&perkReady166(s.cd,api,'p5',api.parameter(16605012)))api.projectile('Bullet_166_P5_QiE_Fly');
  }
  return {
    potentials:[1,2,3,4,5,6,7,8,9,10,11,12,13,41,42,43].map(n=>516600+n),
    actions:()=>[
      {kind:'normal',skill:16610000,tag:'Atk1',normal:true,automatic:true},
      {kind:'skill',skill:16631000,tag:'Skill_Main',loopSeconds:volleys*interval,
        ...(has(1)?{spBudget:context.parameter(16601011)*10000}:{})},
      {kind:'ultimate',skill:16640000,tag:'Ultra'},
      ...(has(12)?[{kind:'dodge',skill:16620000,tag:[3],flag:16,automatic:true,charges:2,spBudget:null}]:[])],
    initialize(api){
      const wind=api.party.filter(actor=>api.actorInfo(actor).element===WIND);
      if(has(11))for(let n=0;n<wind.length;n++){
        api.buffs.add(api.actor,16611011,api.actor);
        for(const actor of wind)if(actor!==api.actor)api.buffs.add(actor,16611012,api.actor);
      }
      if(has(5))for(const actor of wind)if(actor!==api.actor&&api.actorInfo(actor).job===BALANCE)api.buffs.add(actor,16605011,api.actor);
      return {...initialCream166(),stage:0,lastNormal:-10,generation:0,cd:{},creamHits:0,p9Ready:0,buff9:false,buff42:false,p42Next:0,buff4:false,assistResident:false};
    },
    procFacts:s=>({assistResident:s.assistResident}),
    automatic:(_s,api)=>has(12)&&!api.buffs.count(api.actor,16612011)&&api.skillReady?.('dodge')?'dodge':'normal',
    comboTag:(s,_api,key)=>key==='normal'?`Atk${s.stage}`:null,
    cast(s,api,key){
      if(key==='normal'){
        // Action: the phase restarts when the last normal began over 2s ago.
        const stage=(api.time-s.lastNormal>2+1e-9?0:s.stage)%4+1;
        return {...s,stage,lastNormal:api.time};
      }
      if(key==='skill'){
        api.buffs.add(api.actor,16600014,api.actor);
        if(has(2))api.buffs.add(api.actor,16602011,api.actor);
        let p9Ready=s.p9Ready;
        const sp=api.ultimateSp!();
        // P9: AddEnergy(totalEnergy) when SP is not full, at most once per Param minutes.
        if(has(9)&&sp.value<sp.capacity&&api.time>=p9Ready-1e-9){
          api.directSp(api.actor,sp.capacity);
          p9Ready=api.time+api.parameter(16609011)*60;
        }
        const generation=s.generation+1;
        for(let n=1;n<=volleys;n++)api.schedule('bells',n*interval,{generation});
        return {...s,generation,p9Ready};
      }
      if(key==='ultimate'&&potentials[516643])api.buffs.add(api.actor,16643011,api.actor);
      if(key==='dodge'&&has(12))api.buffs.add(api.actor,16612011,api.actor);
      return s;
    },
    end(s,api,key){
      if(key!=='skill')return s;
      api.buffs.remove(api.actor,16600014);api.buffs.remove(api.actor,16602011);
      return {...s,generation:s.generation+1};
    },
    custom(s,api,name){
      const normal=/^Atk([1-4])_Area$/.exec(name);
      if(normal){
        api.area(normal[1]==='4'?'AreaEffect_166_Atk4_QiE_Fall':`AreaEffect_166_Atk${normal[1]}_Area`,'boss');
        if(normal[1]==='4'){const next={...s,cd:{...s.cd}};flyShark(next,api);return next;}
      }
      if(name==='166MainSkillQiEFall'){api.area('AreaEffect_166_SkillMain_QiE_Fall','boss');const next={...s,cd:{...s.cd}};flyShark(next,api);return next;}
      if(name==='166_Ultra_Cake')api.schedule('cake',2);
      return s;
    },
    event(s,api,name,data){
      if(name==='bells'&&data.generation===s.generation){
        // FireBells: the first bell aims at the target, later bells at the
        // same target alternate +10/-10 degrees.
        for(let n=0;n<bells;n++){
          const step=Math.floor((n+1)/2),angle=n===0?0:(n%2===1?1:-1)*10*step,radians=angle*Math.PI/180;
          api.directionalProjectile('Bullet_166_SkillMain_LingDang',{x:0,z:0,dx:Math.cos(radians),dz:Math.sin(radians)});
        }
      }
      if(name==='cake'){
        cakeBuff166(api,has(3));
        if(has(4)){api.buffs.add(api.actor,16604011,api.actor);return {...s,buff4:true};}
      }
      if(name==='cream-land')api.area(String(data.area),'boss');
      return s;
    },
    tick(s,api){
      let next=tickCream166(s,api,has(4),Boolean(potentials[516641]));
      if(next.buff4&&!cakeAlive166(api)){api.buffs.remove(api.actor,16604011);next={...next,buff4:false};}
      // P9 checks the main skill cooldown every frame, P42 the ultimate every 0.5s.
      const cooling=!api.skillReady!('skill');
      if(has(9)&&cooling!==next.buff9){if(cooling)api.buffs.add(api.actor,16609011,api.actor);else api.buffs.remove(api.actor,16609011);next={...next,buff9:cooling};}
      if(potentials[516642]&&api.time+1e-9>=next.p42Next){
        const ult=Boolean(api.ultimateCooling!(api.actor));
        if(ult!==next.buff42){if(ult)api.buffs.add(api.actor,16642011,api.actor);else api.buffs.remove(api.actor,16642011);}
        next={...next,buff42:ult,p42Next:next.p42Next+.5};
      }
      const assistResident=api.party.some(actor=>actor!==api.actor&&Boolean(api.actorResident?.(actor)));
      return assistResident===next.assistResident?next:{...next,assistResident};
    },
    beforeHit(_s,api,tags){
      const once:{id:number;count:number}[]=[];
      const supports=api.party.filter(actor=>api.actorInfo(actor).job===SUPPORT).length;
      if(supports===1&&has(6)&&tags.includes(T166.P6P10))once.push({id:16606001,count:1});
      if(has(8)&&tags.includes(T166.ULTRA))once.push({id:16608001,count:1});
      if(has(5)&&tags.includes(T166.SHARK))once.push({id:16605001,count:1});
      return once;
    },
    afterHit(s,api,tags){
      const next={...s,cd:{...s.cd}};
      if(has(8)&&tags.includes(T166.CAKE_CLAMP))api.buffs.add('boss',16608011,api.actor);
      const mainSkill=tags.includes(T166.BELL)||tags.includes(T166.FALL)||tags.includes(T166.SHARK);
      if(has(8)&&(mainSkill||tags.includes(T166.NORMAL))&&api.buffs.count('boss',16608011)>0&&perkReady166(next.cd,api,'p8',api.parameter(16608011)))
        api.area('AreaEffect_166_P8_CreamBoom','boss');
      if(tags.includes(T166.BELL)&&has(2)&&chance166(api,api.parameter(16602011))&&perkReady166(next.cd,api,'p2',1)){
        api.area('AreaEffect_166_SkillMain_QiE_Fall','boss');flyShark(next,api);
      }
      if(tags.includes(T166.P3)&&has(3)){
        next.creamHits++;
        if(next.creamHits>=api.parameter(16603011)&&perkReady166(next.cd,api,'p3',api.parameter(16603012))){
          next.creamHits=0;api.area('AreaEffect_166_P3_CakeAtk','boss');
        }
      }
      // P7 also heals below an HP threshold; the raid profile keeps full HP.
      if(has(7)&&(tags.includes(T166.FALL)||tags.includes(T166.FLY)))api.buffs.add(api.actor,16607011,api.actor);
      if(has(10)&&tags.includes(T166.P6P10))api.buffs.add(api.actor,16610011,api.actor);
      return next;
    },
    partyHit(s,api,hit){
      // P4: damage from another wind player shortens the ultimate cooldown.
      if(!has(4)||hit.actor===api.actor||hit.actor.includes('#')||api.actorInfo(hit.actor).element!==WIND)return s;
      const next={...s,cd:{...s.cd}};
      if(!perkReady166(next.cd,api,'p4',api.parameter(16604012)))return next;
      if(api.ultimateCooling!(api.actor))api.reduceCooldown(api.parameter(16604011),'ultimate');
      return next;
    },
    partySkillCast(s,api,source){
      // P13: another wind assist casts its support skill.
      if(potentials[516613]&&source!==api.actor&&api.actorInfo(source).element===WIND)api.buffs.add(api.actor,16613011,api.actor);
      return s;
    },
    mark:tags=>windMark166(tags),
    markTriggered(s,api,element,_tags,source){
      if(element===WIND&&source===api.actor&&has(12))api.buffs.add(api.actor,16612011,api.actor);
      return s;
    },
  };
}
