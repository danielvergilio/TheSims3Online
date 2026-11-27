// One read-only inventory in the isolated PID selected by the parent. No hooks/calls/writes.
if(Process.arch!=='ia32'||Process.pointerSize!==4)throw Error('Expected x86 TS3W');
const module=Process.getModuleByName('TS3W.exe');
if(module.base.toString()!=='0x400000')throw Error('Unexpected executable base');
function pointer(address){const p=ptr(address);if(p.isNull()||p.toUInt32()%4)throw Error('Invalid aligned pointer '+p);return p;}
function readp(address){return pointer(address).readPointer();}
const manager=readp('0x11eb490'),sentinel=manager.add(0x20),first=readp(sentinel);
let node=first,previous=sentinel;const seen=new Set(),listeners=[];
while(!node.equals(sentinel)){
  if(listeners.length>=256||seen.has(node.toString()))throw Error('List bound/cycle');
  seen.add(node.toString());
  const next=readp(node),prev=readp(node.add(4));
  if(!prev.equals(previous))throw Error('List changed or prev mismatch');
  const listener=readp(node.add(8)),vtable=readp(listener),entries=[];
  for(let n=0;n<10;n++)entries.push(readp(vtable.add(4*n)).toString());
  if(!readp(node).equals(next))throw Error('List changed during read');
  listeners.push({node:node.toString(),listener:listener.toString(),vtable:vtable.toString(),entries});previous=node;node=next;
}
if(!readp(sentinel).equals(first)||!readp(sentinel.add(4)).equals(previous))throw Error('List changed before completion');
const world=readp('0x11ecbc4'),terrain=readp(world.add(0x54)),flags={};
for(let i=0x41;i<=0x46;i++)flags['0x'+i.toString(16)]=world.add(i).readU8();
send({kind:'live-persistence-inventory',pid:Process.id,module:module.path,manager:manager.toString(),listeners,world:{pointer:world.toString(),flags,rootsBegin:readp(world.add(0x9c)).toString(),rootsEnd:readp(world.add(0xa0)).toString(),globalLayer:readp(world.add(0xb0)).toString(),resourceBase:readp(world.add(0x80)).toString(),resourceMemory:readp(world.add(0x84)).toString(),terrain:terrain.toString(),terrainBacking:terrain.isNull()?null:readp(terrain.add(8)).toString()},threads:{render:ptr('0x11d8a88').readU32(),simulator:ptr('0x11d8a8c').readU32()},limit:'Live read without world freeze; pointer consistency checks are not an atomic snapshot proof'});
