const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const target = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const b = fs.readFileSync(target);
const sha256 = crypto.createHash('sha256').update(b).digest('hex');
if (sha256 !== '10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609') throw Error('Unexpected executable');
const pe = b.readUInt32LE(0x3c), opt = pe + 24, base = b.readUInt32LE(opt + 28);
const sections = [];
for (let i=0, s=opt+b.readUInt16LE(pe+20); i<b.readUInt16LE(pe+6); i++,s+=40)
  sections.push({name:b.toString('ascii',s,s+8).replace(/\0.*$/, ''), va:b.readUInt32LE(s+12),size:b.readUInt32LE(s+16),offset:b.readUInt32LE(s+20)});
function address(offset) { const s=sections.find(s=>offset>=s.offset&&offset<s.offset+s.size);return s?base+s.va+offset-s.offset:null; }
function fileOffset(va) {const s=sections.find(s=>va>=base+s.va&&va<base+s.va+s.size);if(!s)throw Error('Unmapped address');return s.offset+va-base-s.va;}
if(process.argv[2]==='persist-tables') {
  const words=[];
  for(let va=0x101a1a0;va<0x101a22c;va+=4)words.push({address:'0x'+va.toString(16),value:'0x'+b.readUInt32LE(fileOffset(va)).toString(16)});
  fs.writeFileSync(path.resolve(__dirname,'../artifacts/save-resume-investigation/native-persist-table-candidates.json'),JSON.stringify({target,sha256,words},null,2)+'\n');
  console.log(JSON.stringify(words));process.exit(0);
}
const strings=[];
const barrier=process.argv[2]==='barrier';
const wanted=barrier ? /LoadSaveManager_SaveGame|GameUtils_(Pause|Unpause)Impl|Gameflow.*(Pause|Speed)|Simulator.*(Suspend|Stop|Pause|Yielding)/ : /TaskControl_|NativePersist|Services\/Persist|LoadSaveManager_(CreateNativeWriter|DestroyNativeWriter|NativeRead|NativeWrite)/;
const text=b.toString('latin1'), re=/[\x20-\x7e]{5,300}/g;
for (const m of text.matchAll(re)) if (wanted.test(m[0])) {
  const va=address(m.index), refs=[];
  if (va!==null) {const needle=Buffer.alloc(4);needle.writeUInt32LE(va);let p=-1;while((p=b.indexOf(needle,p+1))!==-1) refs.push({offset:p,address:address(p),bytes:b.subarray(Math.max(0,p-10),p+14).toString('hex')});}
  strings.push({value:m[0],offset:m.index,address:va,refs:refs.map(r=>({...r, precedingPointer:'0x'+b.readUInt32LE(r.offset-4).toString(16)}))});
}
const result={target,sha256,scope:'Raw PE string and pointer candidates; not verified call targets',strings};
fs.writeFileSync(path.resolve(__dirname,'../artifacts/save-resume-investigation/'+(barrier?'native-barrier-candidates':'native-task-candidates')+'.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({sha256,candidates:strings.map(s=>({value:s.value,address:s.address,precedingPointers:s.refs.map(r=>r.precedingPointer)}))},null,2));
