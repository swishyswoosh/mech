import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DemoProtocolRunner} from '../../../app/session/DemoPlayback.ts';
import {DemoSession} from '../../../app/session/DemoSession.ts';
import {DemoPreferences} from '../../../app/session/DemoPreferences.ts';
import type {Recipe,RunSnapshot} from '../../../core/automation.ts';
const recipe:Recipe={version:1,name:'Short sound',steps:[{id:'sound',atMs:0,durationMs:30,action:{type:'audio',sector:184}}]};
function fixture(){const port=new DemoSession(new DemoPreferences({load:()=>null,save:()=>{}},()=>null));const states:RunSnapshot[]=[];return{port,states,runner:new DemoProtocolRunner(port,s=>states.push(s))};}
test('canceling a pending preview start prevents its resurrection',async()=>{
 const {runner,port,states}=fixture();let ready!:()=>void;
 const playing=runner.play(recipe,()=>{void runner.cancel();return new Promise<void>(resolve=>{ready=resolve;});});
 await runner.cancel();ready();await playing;
 assert.equal(port.store.getSnapshot().demo?.playback,undefined);assert.equal(states.some(s=>s.status==='running'),false);
});
test('a completed local protocol clears playback without generating sensor events',async()=>{
 const {runner,port,states}=fixture();const events:unknown[]=[];port.subscribeEvents(e=>events.push(e));
 await runner.play(recipe);assert.equal(states.at(-1)?.status,'completed');
 assert.equal(port.store.getSnapshot().demo?.playback,undefined);assert.deepEqual(events,[]);
});
test('the protocol Stop action clears simulated sound and drive immediately',async()=>{
 const {runner,port}=fixture();const playing=runner.play({...recipe,steps:[{...recipe.steps[0],durationMs:1000}]});
 await new Promise(resolve=>setTimeout(resolve,10));assert.ok(port.store.getSnapshot().demo?.playback);
 await runner.cancel();await playing;assert.equal(port.store.getSnapshot().demo?.playback,undefined);
 assert.deepEqual(port.store.getSnapshot().demo?.drive,[0,0]);
});
test('light protocol preview stays cancellable for its duration and leaves no fake playback',async()=>{
 const {port}=fixture();let finished=false;
 const playing=port.runDeviceLightRecipe({frames:[{atMs:0,transitionMs:500,controls:Array(8).fill(0)}]}).then(()=>{finished=true;});
 await new Promise(resolve=>setTimeout(resolve,10));assert.equal(finished,false);
 await port.stopDeviceLightRecipe();await playing;assert.equal(finished,true);assert.equal(port.store.getSnapshot().demo?.playback,undefined);
});
