const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {embedNoIntro, verifyNoIntroAsset} = require('./embed-nointro');
const root = path.resolve(__dirname, '..');
const directory = path.join(root, 'artifacts', 'no-intro-tests', crypto.randomUUID());
fs.mkdirSync(directory, {recursive: true});
const packageSource = path.join(root, 'artifacts', 'TS3MultiplayerObservation-v35.package');
const canonical = path.join(root, 'probe', 'resources', 'NoIntroMaxis.package');
const target = path.join(directory, 'Multiplayer.package');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sourceHash = hash(packageSource), assetHash = hash(canonical);
let checks = 0;
function check(value, message) {assert.ok(value, message); ++checks;}
function throws(fn, pattern) {assert.throws(fn, pattern); ++checks;}
check(verifyNoIntroAsset(), 'reviewed canonical package accepted');
fs.copyFileSync(packageSource, target);
const merged = embedNoIntro(target);
check(merged.videoCount === 14 && merged.dataOnly, 'all fourteen reviewed video replacements included');
check(merged.added === 0 || merged.added === 14, 'merge adds the complete set or recognizes an existing complete set');
check(merged.total === merged.preserved + merged.added, 'resource count matches exact additions');
check(fs.existsSync(merged.backup) && hash(merged.backup) === sourceHash, 'pre-merge MP bytes preserved in backup');
check(merged.sha256 === hash(target), 'merged package fingerprint verified');
check(hash(packageSource) === sourceHash && hash(canonical) === assetHash, 'official input package and canonical source remain untouched');
const again = embedNoIntro(target);
check(again.added === 0 && again.total === merged.total, 'second merge does not duplicate resources');
check(again.preserved === merged.total, 'second merge preserves every existing resource byte');
const altered = path.join(directory, 'altered.package');
const alteredBytes = fs.readFileSync(canonical); alteredBytes[100] ^= 1; fs.writeFileSync(altered, alteredBytes);
throws(() => verifyNoIntroAsset(altered), /differs/);
throws(() => embedNoIntro(canonical), /restricted to build artifacts/);
check(hash(canonical) === assetHash, 'rejected destination does not modify canonical asset');
const fixture = path.join(directory, 'ConflictFixture.cs');
const fixtureExe = path.join(directory, 'ConflictFixture.exe');
const conflict = path.join(directory, 'Conflicting.package');
fs.writeFileSync(fixture, String.raw`using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;
class ConflictFixture {
    static void Main(string[] args) {
        AppDomain.CurrentDomain.AssemblyResolve += (sender,e) => { string p=Path.Combine(@"C:\Program Files\s3pe",new AssemblyName(e.Name).Name+".dll"); return File.Exists(p)?Assembly.LoadFrom(p):null; };
        Build(args);
    }
    static void Build(string[] args) {
        IPackage package=Package.NewPackage(0);
        try {
            using(MemoryStream bytes=new MemoryStream(new byte[72])) {
                package.AddResource(new ResourceKey{ResourceType=0xB1CC1AF6,ResourceGroup=0,Instance=0x799AE80054CEE156UL},bytes,false);
                package.SaveAs(args[0]);
            }
        } finally {Package.ClosePackage(0,package);}
    }
}
`, 'utf8');
function run(command, args) {
  const result = spawnSync(command, args, {cwd: root, encoding: 'utf8', windowsHide: true});
  if (result.error || result.status !== 0) throw result.error || Error((result.stdout || '') + (result.stderr || ''));
}
run('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/target:exe', '/platform:x86', '/main:ConflictFixture',
  '/out:' + fixtureExe, '/reference:C:/Program Files/s3pe/s3pi.Package.dll', '/reference:C:/Program Files/s3pe/s3pi.Interfaces.dll',
  path.join(root, 'artifacts', 'no-intro', 'EmbedNoIntro.cs'), fixture]);
run(fixtureExe, [conflict]);
const conflictHash = hash(conflict);
throws(() => embedNoIntro(conflict), /Conflicting existing video resource/);
check(hash(conflict) === conflictHash, 'resource conflict leaves target bytes intact');
const receipt = {passed: true, checks, directory, sourceSha256: sourceHash, canonicalSha256: assetHash,
  merged, secondMerge: again, scope: 'Resource merge and provenance checks only; no TS3 launch or video playback was exercised.'};
fs.writeFileSync(path.join(directory, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify({passed: true, checks, receipt: path.join(directory, 'receipt.json')}));
