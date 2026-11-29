# Replacing loading music

## Finding for the supported Steam build

The locally extracted `Sims3GameplaySystems.dll` (SHA-256 `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5`, MVID `93888136-f497-44aa-b399-a2926b2454fc`) defines `MusicMode.Load = 2` and `MusicMode.Theme = 1`. `AudioManager.SetMusicMode` selects `music_load` for Load and `music_theme` for Theme, then calls `Sims3.SimIFace.Audio.StartSound(name, callback)`. This is static IL evidence from the supported game build, not a runtime test of a replacement.

The local base-game `GameData/Shared/Packages/FullBuild1.package` has these resources:

| Use | Type | Group | Instance | Size |
| --- | --- | --- | --- | ---: |
| Loading sound definition, `music_load` | `AUDTUN` `8070223D` | `001407EC` | `1933D430BEC861C5` | 101 bytes |
| Loading music data, `.sns` | `_AUD` `01EEF63A` | `001407EC` | `8CB37E834E9197ED` | 1,207,040 bytes |
| Loading music header, `.snr` | `_AUD` `01A527DB` | `001407EC` | `8CB37E834E9197ED` | 16 bytes |
| Theme sound definition, `music_theme` | `AUDTUN` `8070223D` | `001407EC` | `BBE372153FE38478` | 89 bytes |
| Theme music data, `.sns` | `_AUD` `01EEF63A` | `001407EC` | `5F25B76F5ABC0A0B` | 2,227,776 bytes |
| Theme music header, `.snr` | `_AUD` `01A527DB` | `001407EC` | `5F25B76F5ABC0A0B` | 8 bytes |

The `music_load` definition contains the loading audio Instance ID at byte offset 73; the theme definition contains its audio Instance ID at offset 61. Both refer to a shared parent `AUDTUN` `8070223D-001407EC-256AE5702699875E`. Run `node .\scripts\run-loading-audio-inventory.js "C:\path\to\The Sims 3"` to repeat the read-only inventory with your own installation. The tool needs s3pe/s3pi and the Windows .NET Framework C# compiler. Set `TS3_S3PE_DIR` if s3pe is installed elsewhere. Other game editions must be inventoried independently.

## Practical replacement path

Create a separate default-replacement `.package` containing **your own encoded** `.sns` and `.snr` under the exact loading TGI pair above. Use the theme pair as well if the initial theme should change. Keep the original `AUDTUN` definitions for the first experiment: their links already point to those IDs. Do not modify or redistribute `FullBuild1.package`. A replacement package can be removed without changing the game installation.

The [music replacement author](https://modthesims.info/d/661824/fashion-music-replacement-for-the-sims-3.html) shipped a base-game-compatible Main Theme/Loading package, built with s3pe and EA Layer 3. The [custom music tutorial and follow-up discussion](https://modthesims.info/t/593707) describe exporting stereo audio at 44.1 kHz, encoding it to the game's `.sns`/`.snr` format, importing those two resources into a package with matching TGI, and testing looping and transitions. Other creators report distortion or crashes from incorrect encoding or headers. Test with a short original or licensed track in a disposable profile before shipping music. The ordinary `Documents/Electronic Arts/The Sims 3/Custom Music` folder is for the in-game custom radio channel; it does not by itself replace loading audio.

Replacing the existing loading sample gives one selected track at a time. Multiple new tracks in the loading playlist require a separate experiment: a [mod author reports](https://modthesims.info/t/593707) that edits to the non-radio `AUDTUN` playlists were not reliably honored. Do not claim random rotation until it is demonstrated in this build.

## Integrating with this project

The launcher creates a clean temporary Documents profile. `tools/runtime-profile.js` currently writes a `Resource.cfg` that loads only `TS3MultiplayerObservation.package`, verifies that this is the only file in `Mods/Packages`, and rejects unexpected content. Thus a personal Mods folder or an external loading-music mod is **not** imported into a multiplayer session. To ship an approved music package, extend the temporary profile's explicit package list, hash verification, and `Resource.cfg` together. Include that package hash in `tools/network-client.js` compatibility so different players cannot silently use different assets. Keep the server's initial save unchanged; music is a client asset, not save content. Validate both the initial launch and `-worldFile` world loading, because the latter skips save selection but does not eliminate loading.

No custom track was supplied for this investigation. No music package was built or loaded in the game, and these static/package findings do not establish which track is audible at every startup stage.
