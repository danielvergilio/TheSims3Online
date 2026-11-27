const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../artifacts/save-resume-investigation/runtime/1793750013399');
const bundle=JSON.parse(fs.readFileSync(path.join(dir,'rea-listener-inventory-bundle.json'),'utf8'));
const id='ev_f7ab4b4995aa74b08eea09fd8519cde8b8547f8605d570245b51c291b4f04202';
function find(value){if(!value||typeof value!=='object')return null;if(value.evidence_id===id&&value.normalized_result?.messages)return value;for(const child of Object.values(value)){const found=find(child);if(found)return found;}return null;}
const record=find(bundle);if(!record)throw Error('Expected REA observation absent');
const result=record.normalized_result,messages=result.messages.filter(x=>x.type==='send'&&x.payload?.kind==='live-persistence-inventory');
if(messages.length!==1||messages[0].payload.pid!==21300||result.messages_truncated||result.cleanup_error)throw Error('Incomplete/unexpected inventory');
const payload=messages[0].payload;
const artifact={evidenceId:id,...payload,cleanup:'Bounded instrument_with_frida completed with cleanup_error=null; subsequent close confirmed no open session. Game stopped after observation.',identityLimit:record.limitations};
fs.writeFileSync(path.join(dir,'live-persistence-inventory.json'),JSON.stringify(artifact,null,2)+'\n');
console.log(JSON.stringify({evidenceId:id,listeners:payload.listeners.map(x=>({vtable:x.vtable,pre:x.entries[3],post:x.entries[5],root:x.entries[7]})),world:payload.world,threads:payload.threads}));
