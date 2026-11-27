const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'probe/Observation.cs'), 'utf8');
const bootstrap = fs.readFileSync(path.join(root, 'probe/PlayerBootstrap.cs'), 'utf8');
const signature = 'private static unsafe bool PublishSharedLocked(';
const start = source.indexOf(signature), open = source.indexOf('{', start);
assert.ok(start >= 0 && open > start, 'production publisher exists');
let end = open + 1, depth = 1;
for (; depth && end < source.length; ++end) { if (source[end] === '{') ++depth; else if (source[end] === '}') --depth; }
assert.equal(depth, 0, 'complete production publisher body extracted');
assert.match(bootstrap, /private static void ResetPlayerBootstrap\(\)\s*\{\s*sPlayerRegistrationPublished = false;/, 'new world resets registration gate');
const capacity = source.match(/private const uint RingCapacity = \d+;/)[0];
const constants = ['PlayerNetworkBase', 'PlayerSpawnAnnouncement'].map(name => bootstrap.match(new RegExp(`private const (?:ulong|uint) ${name} = [^;]+;`))[0]).join('\n');
const output = path.join(root, 'artifacts/PlayerRegistrationHarness.exe');
const fixture = path.join(root, 'artifacts/PlayerRegistrationHarness.cs');
fs.writeFileSync(fixture, `using System;
unsafe class PlayerRegistrationHarness {
  ${capacity}
  ${constants}
  static byte* sBufferPtr;
  static bool MultiplayerSessionFailed, PlayerModeEnabled=true, sPlayerRegistrationPublished;
  static bool PlayerConfigurationReady=true,PlayerNetworkTransportEnabled;
  static int sPlayerSlot=2, checks, pendingFailures;
  static string failureCode;
  static void PublishPendingMultiplayerFailure() { ++pendingFailures; }
  static void FailMultiplayerSession(string code,string message) { MultiplayerSessionFailed=true;failureCode=code; }
  ${source.slice(start, end)}
  static void Check(bool value,string message) { ++checks;if(!value)throw new Exception(message); }
  static uint Written { get { return *(uint*)(sBufferPtr+16); } }
  static uint TypeAt(uint index) { return *(uint*)(sBufferPtr+64+(index%RingCapacity)*32); }
  static void Reset() {
    for(int i=0;i<64+RingCapacity*32;++i)sBufferPtr[i]=0;
    MultiplayerSessionFailed=false;PlayerModeEnabled=true;sPlayerRegistrationPublished=false;failureCode=null;pendingFailures=0;
    PlayerConfigurationReady=true;PlayerNetworkTransportEnabled=false;
  }
  public static void Main() {
    byte* ring=stackalloc byte[64+(int)RingCapacity*32];sBufferPtr=ring;Reset();ulong own=PlayerNetworkBase+2;
    foreach(uint type in new uint[]{0xffffffb2,0xffffffa3,0xffffffb0}) {
      Check(!PublishSharedLocked(type,own,1,20000),"owner frame cannot publish before D0: "+type);
      Check(Written==0&&*(uint*)(sBufferPtr+24)==0&&!MultiplayerSessionFailed,"deferred owner frame must not mutate ring or fail session");
    }
    Check(PublishSharedLocked(2,own,1,2)&&Written==1&&!sPlayerRegistrationPublished,"selection2 remains allowed before player registration");
    Check(PublishSharedLocked(PlayerSpawnAnnouncement,own,2,0)&&sPlayerRegistrationPublished&&Written==2,"own D0 opens gate only after FIFO write");
    foreach(uint type in new uint[]{0xffffffb2,0xffffffa3,0xffffffb0}) Check(PublishSharedLocked(type,own,1,20000),"registered owner frame is released");
    uint[] ordered={2,PlayerSpawnAnnouncement,0xffffffb2,0xffffffa3,0xffffffb0};
    for(uint i=0;i<ordered.Length;++i)Check(TypeAt(i)==ordered[i],"FIFO must place D0 before every owner-only frame");
    Reset();Check(PublishSharedLocked(PlayerSpawnAnnouncement,PlayerNetworkBase+1,1,0)&&!sPlayerRegistrationPublished,"another logical Sim D0 cannot open this player's gate");
    Reset();*(uint*)(sBufferPtr+16)=RingCapacity;
    Check(!PublishSharedLocked(PlayerSpawnAnnouncement,own,2,0)&&!sPlayerRegistrationPublished,"full ring cannot mark an unpublished D0 registered");
    Check(Written==RingCapacity&&*(uint*)(sBufferPtr+24)==1&&failureCode=="TRANSPORT_RING_FULL","full ring preserves write index and uses real failure path");
    Reset();PlayerModeEnabled=false;
    Check(PublishSharedLocked(0xffffffb2,own,1,20000)&&Written==1&&!sPlayerRegistrationPublished,"legacy mode keeps previous owner-frame behavior");
    Reset();sBufferPtr=null;Check(!PublishSharedLocked(PlayerSpawnAnnouncement,own,2,0)&&!sPlayerRegistrationPublished,"missing ring cannot open registration gate");
    sBufferPtr=ring;Reset();MultiplayerSessionFailed=true;
    Check(!PublishSharedLocked(PlayerSpawnAnnouncement,own,2,0)&&pendingFailures==1&&Written==0&&!sPlayerRegistrationPublished,"failed session cannot publish/register");
    Reset();PlayerModeEnabled=false;PlayerNetworkTransportEnabled=true;
    foreach(uint type in new uint[]{0xfffffff0,0xfffffff1,0xfffffff3,0xfffffff4,0xfffffff5,0xfffffff6,0xfffffff7,
      0xffffffe0,0xffffffe1,0xffffffe2,0xffffffe3,0xffffffe4,0xffffffe5,0xffffffe7})
      Check(!PublishSharedLocked(type,own,1,2)&&Written==0&&!MultiplayerSessionFailed,"network bootstrap must never emit legacy observer/EXEC frame: "+type);
    Check(PublishSharedLocked(0xffffffe6,1,0,1)&&Written==1,"thread diagnostics remain allowed during network bootstrap");
    Check(PublishSharedLocked(0xfffffff2,own,1,2)&&Written==2,"passive interaction observation remains allowed");
    Reset();PlayerModeEnabled=false;PlayerConfigurationReady=false;
    Check(!PublishSharedLocked(0xfffffff0,own,1,2)&&Written==0,"unknown not-yet-ready configuration cannot leak legacy position before native chooses network mode");
    Console.WriteLine("Player registration: "+checks+" checks passed against production publisher; no game or EA assemblies loaded.");
  }
}
`, 'utf8');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const build = spawnSync(compiler, ['/nologo', '/unsafe', '/platform:x86', '/out:' + output, fixture], {stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const test = spawnSync(output, [], {stdio: 'inherit'});
if (test.error) throw test.error;
if (test.status === 0) { fs.unlinkSync(output); fs.unlinkSync(fixture); }
process.exitCode = test.status === 0 ? 0 : test.status || 1;
