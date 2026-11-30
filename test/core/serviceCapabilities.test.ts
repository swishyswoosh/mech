import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCommand} from '../../core/gates.ts';
import {commands} from '../../core/commands.ts';
import {identityQueries} from '../../core/droidReadbacks.ts';
import {serviceCommands,decodeServiceReading} from '../../core/service.ts';

test('processor name is a usable read-only identity query',()=>{
  const query=identityQueries.find(item=>item.cid===31)!;
  assert.equal(query.available,true);
  assert.doesNotThrow(()=>validateCommand(query.command()));
  assert.throws(()=>validateCommand({...commands.identity(31),data:Uint8Array.of(0)}),/length/);
});

test('indexed factory records can be read only through an explicit service session',()=>{
  for(const index of [0,1]) {
    const command=serviceCommands.read('indexed-tuple',index);
    assert.throws(()=>validateCommand(command),/service session/);
    assert.doesNotThrow(()=>validateCommand(command,{serviceSession:true}));
    const reading=decodeServiceReading('indexed-tuple',{
      flags:1,did:31,cid:18,seq:7,error:0,data:Uint8Array.of(0x12,0x34,0x89,0xab,0xcd,0xef),
    },index);
    assert.deepEqual(reading,{kind:'indexed-tuple',index,field16:0x1234,field32:0x89abcdef});
  }
  assert.throws(()=>validateCommand({did:31,cid:18,data:Uint8Array.of(0,2)},{serviceSession:true}),/0 or 1/);
  assert.throws(()=>validateCommand({did:31,cid:18,data:Uint8Array.of(0)},{serviceSession:true}),/length/);
});

test('unsupported configuration and power bridge requests fail before transmission',()=>{
  for(const [did,cid,data] of [[2,64,[0]],[2,67,[]],[19,10,[]]] as const) {
    assert.throws(()=>validateCommand({did,cid,data:Uint8Array.from(data)},{serviceSession:true}),/unsupported/i);
  }
});

test('resolved maintenance and persistent factory writes remain restricted',()=>{
  for(const [did,cid,data] of [[16,4,[]],[31,17,[0,0,0,0,0,0,0,0]]] as const) {
    assert.throws(()=>validateCommand({did,cid,data:Uint8Array.from(data)},{serviceSession:true}),/restricted/i);
  }
});
