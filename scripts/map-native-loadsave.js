const fs = require('node:fs');
const file = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const b = fs.readFileSync(file), pe = b.readUInt32LE(0x3c), opt = pe + 24;
const base = b.readUInt32LE(opt+28), table = opt+b.readUInt16LE(pe+20);
const sections=Array.from({length:b.readUInt16LE(pe+6)},(_,i)=>{const p=table+i*40;return {rva:b.readUInt32LE(p+12),raw:b.readUInt32LE(p+20),size:b.readUInt32LE(p+16)};});
function toVa(off){const s=sections.find(s=>off>=s.raw&&off<s.raw+s.size);return s?base+s.rva+off-s.raw:null;}
function strVa(va){const s=sections.find(s=>va-base>=s.rva&&va-base<s.rva+s.size);if(!s)return null;const p=s.raw+va-base-s.rva;const end=b.indexOf(0,p);return b.subarray(p,end).toString('utf8');}
const out=[];
for(let p=0xd601c0;p<0xd60400;p+=8){const fn=b.readUInt32LE(p),name=strVa(b.readUInt32LE(p+4));out.push({tableVa:'0x'+toVa(p).toString(16),functionVa:'0x'+fn.toString(16),name});}
console.log(JSON.stringify(out,null,2));
