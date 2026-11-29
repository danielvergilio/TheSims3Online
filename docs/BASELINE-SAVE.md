# Included Sunset Valley starting save

The repository includes [`artifacts/baselines/Sunset Valley.sims3`](../artifacts/baselines/Sunset%20Valley.sims3). A fresh clone can serve this save without creating a world first. The [example configuration](../multiplayer.config.example.json) points `server.worldDirectory` to it, and `tools/setup-multiplayer.js` verifies its five files against the [SHA-256 manifest](../artifacts/baselines/Sunset%20Valley.manifest.json). The server distributes a separate copy to each client; the tracked original must remain unchanged.

This save was created from a new Sunset Valley game in a disposable Documents profile on 29 November 2026 using the supported Steam 1.67 build in base-game mode. The preparation log reported zero non-player Sims, households, and descriptions after cleanup. A provisional household with three Sims remained at save time; the player bootstrap removes it on session entry. The five files total 17,290,872 bytes.

```powershell
node .\scripts\check-public-baseline.js
```

A local server test delivered and verified all five files in two separate client caches. Later, the two-process same-PC test used the configured included save and reached the shared world through the `/2` server, with one client using the temporary public tunnel. This verifies loading in that test setup, not a full clean-clone installation, long-session gameplay, FPS, or permanent suppression of every NPC path. The runtime sweep remains active. Each player still needs their own supported copy of The Sims 3. See [DIRECT-LINK-TEST.md](DIRECT-LINK-TEST.md).

To use another world, set `server.worldDirectory` to a `.sims3` save with two free residential lots and start a new session. Do not upload additional saves without reviewing their contents and permission to distribute them.
