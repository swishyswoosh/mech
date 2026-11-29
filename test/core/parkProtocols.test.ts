import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AutomationRunner} from '../../core/automation.ts';
import type {Recipe,RunSnapshot} from '../../core/automation.ts';
import {PatrolRunner} from '../../app/session/PatrolRunner.ts';
import {animationTimelines} from '../../core/animationTimelines.ts';
import {blockedInPark} from '../../core/park.ts';

for(const patrol of [false,true])test(`${patrol?'Patrol':'Protocol'} retains animation cues in Park and skips wheels`,async()=>{
 let now=0;const sent:any[]=[],lights:any[]=[],states:RunSnapshot[]=[];
 let prepared=0,finished=0,reads=0;
 const duration=animationTimelines[30].durationMs+100;
 const recipe:Recipe={version:1,name:'Park animation',steps:[{id:'animation',atMs:0,durationMs:duration,repeat:2,action:{type:'animation',id:30}}]};
 if(!patrol)recipe.steps.push({id:'drive',atMs:duration*2,durationMs:100,action:{type:'drive',speed:50,heading:0}});
 const create=(changed:(s:RunSnapshot)=>void)=>new AutomationRunner({
  parked:true,replaceSources:async()=>{},armMotion(){},stop:async()=>{},
  parkAnimation:{prepareLights:async()=>{prepared++;},readDome:async()=>{reads++;return 20;},startLights:async recipe=>{lights.push(recipe);},finishLights:async()=>{finished++;now+=1600;}},
  execute:async command=>{sent.push(command);},
 },changed,{now:()=>now,wait:async ms=>{now+=ms;}});
 const runner=patrol?new PatrolRunner(create,async()=>{},s=>states.push(s)):create(s=>states.push(s));
 await runner.play(recipe);
 assert.equal(states.at(-1)?.status,'completed',JSON.stringify(states.at(-1)));
 assert.ok(sent.some(c=>c.did===26&&c.cid===7),'animation sound must play');
 assert.ok(sent.some(c=>c.did===23&&c.cid===15),'animation dome must move');
 assert.equal(lights.length,2,'both animation iterations must play lights');
 assert.equal(reads,2);assert.equal(finished,2);assert.ok(prepared>0);
 assert.ok(sent.every(c=>!blockedInPark(c)),'no opaque animation or wheel movement');
});

for(const phase of ['prepare','cue','cleanup'])test(`Park protocol cancellation during ${phase} prevents subsequent cues`,async()=>{
 let now=0,cues=0;const states:RunSnapshot[]=[];
 const runner=new AutomationRunner({parked:true,replaceSources:async()=>{},armMotion(){},stop:async()=>{},
  parkAnimation:{prepareLights:async()=>{if(phase==='prepare')await runner.cancel(false);},readDome:async()=>0,
   startLights:async()=>{},finishLights:async()=>{if(phase==='cleanup')await runner.cancel(false);}},
  execute:async c=>{if(c.did===26&&c.cid===7){cues++;if(phase==='cue')await runner.cancel(false);}},
 },s=>states.push(s),{now:()=>now,wait:async ms=>{now+=ms;}});
 await runner.play({version:1,name:'Cancel',steps:[{id:'a',atMs:0,durationMs:1000,repeat:2,action:{type:'animation',id:30}}]});
 assert.equal(states.at(-1)?.status,'cancelled');assert.equal(cues,phase==='prepare'?0:1);
});

test('a stalled Park animation acknowledgment expires without renewing its lease',async()=>{
 let release!:()=>void,renewals=0;const states:RunSnapshot[]=[],sent:number[]=[];
 const pending=new Promise<void>(resolve=>{release=resolve;});
 const runner=new AutomationRunner({parked:true,replaceSources:async()=>{},armMotion(){},stop:async()=>{},
  acquireSourceLease:async()=>{},renewSourceLease:()=>{renewals++;},releaseSourceLease:()=>{},
  parkAnimation:{prepareLights:async()=>{},readDome:async()=>0,startLights:async()=>{},finishLights:async()=>{}},
  execute:async c=>{sent.push(c.cid);await pending;},
 },s=>states.push(s));
 const playing=runner.play({version:1,name:'Blocked',steps:[{id:'a',atMs:0,durationMs:1000,action:{type:'animation',id:30}}]});
 await new Promise(resolve=>setTimeout(resolve,300));
 assert.equal(renewals,0);release();await playing;
 assert.equal(sent.length,1);assert.equal(states.at(-1)?.status,'failed');assert.match(states.at(-1)?.error??'',/expired/);
});
