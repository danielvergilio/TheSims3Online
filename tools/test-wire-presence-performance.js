// Deterministic operation counts plus synthetic CLR timing; never launches TS3.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {extractMethod} = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const baseline = path.join(root, 'artifacts/performance-before-20261101/NetworkLifecycle.before.cs');
const actual = path.join(root, 'probe/NetworkLifecycle.cs');
const fixture = path.join(root, 'artifacts/WirePresencePerformance.fixture.cs');
const output = path.join(root, 'artifacts/WirePresencePerformanceHarness.exe');
const snapshot = extractMethod(baseline, 'private static List<InteractionInstance> SnapshotWireQueue(').replace('SnapshotWireQueue(', 'BaselineSnapshotWireQueue(');
const before = extractMethod(baseline, 'private static bool IsWireMemberPresent(').replace('IsWireMemberPresent(', 'BaselineIsWireMemberPresent(').replace('SnapshotWireQueue(', 'BaselineSnapshotWireQueue(');
const after = extractMethod(actual, 'private static bool IsWireMemberPresent(');
fs.writeFileSync(fixture, `using System;using System.Collections.Generic;using Sims3.Gameplay.Actors;using Sims3.Gameplay.Interactions;namespace TS3MultiplayerObservation{public partial class Bootstrap{${snapshot}\n${before}\n${after}}}\n`);
try {
  const compile = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/optimize+', '/out:' + output,
    path.join(root, 'tools/tests/WirePresencePerformanceHarness.cs'), fixture], {encoding: 'utf8'});
  if (compile.error) throw compile.error;
  if (compile.status !== 0) throw Error(compile.stdout + compile.stderr);
  const run = spawnSync(output, [], {encoding: 'utf8'});
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error(run.stdout + run.stderr);
  const result = JSON.parse(run.stdout.trim());
  fs.writeFileSync(path.join(root, 'artifacts/wire-presence-performance.json'), JSON.stringify({...result, actualGameLaunched: false}, null, 2) + '\n');
  console.log(`Wire presence: ${result.checks} checks; running queue visits ${result.runningBefore.queueVisits} -> ${result.runningAfter.queueVisits}; queued comparisons ${result.queuedBefore.equalityComparisons} -> ${result.queuedAfter.equalityComparisons}.`);
  console.log(`Synthetic CLR/64 queued items/10000 checks: running ${result.runningBefore.milliseconds}ms -> ${result.runningAfter.milliseconds}ms; queued ${result.queuedBefore.milliseconds}ms -> ${result.queuedAfter.milliseconds}ms; no TS3 started.`);
} finally {
  if (fs.existsSync(fixture)) fs.unlinkSync(fixture);
  if (fs.existsSync(output)) fs.unlinkSync(output);
}
