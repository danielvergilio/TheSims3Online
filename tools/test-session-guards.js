const path = require('node:path');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const output = path.join(root,'artifacts/SessionGuardsHarness.exe');
for (const [exe,args] of [
 ['C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',['/nologo','/out:'+output,...['tools/tests/SessionGuardsHarness.cs','probe/SessionUiPolicy.cs','probe/SessionEventPolicy.cs'].map(file=>path.join(root,file))]],
 [output,[]],
]) {
 const result=spawnSync(exe,args,{cwd:root,stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
fs.unlinkSync(output);
