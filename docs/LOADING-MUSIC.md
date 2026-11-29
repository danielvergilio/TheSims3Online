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

## Included replacement and local installation

The project includes a default loading-music package and a builder for replacements. Its four resources replace the base game's loading and theme audio at the matching IDs above. The example configuration enables the included package. The normal launcher copies it into each clean temporary Documents profile, adds its exact name to `Resource.cfg`, and verifies its SHA-256 before launch. All connected players must use the same package bytes; the package hash is included in session compatibility.

For the maintainer's local test, `Sunsoaked Loop.mp3` is assigned to world loading (`music_load`) and `Suburban Afternoon.mp3` to the initial theme (`music_theme`). The original downloads remain untouched. The encoded package is `artifacts/loading-music/TS3MultiplayerLoadingMusic.package`, SHA-256 `657fd984d7fb57945eecea6dbd242e27ce55c82b42a8e6fcc2edcc25149384fd`. Both encoded streams round-tripped through EALayer3 into 44.1 kHz stereo MP3 with the expected durations. On 29 November 2026, the supported Steam game loaded the server's world with this package in its verified temporary profile, reached Live mode, and the maintainer confirmed that the replacement music worked in game. This is a single-client runtime test; other game editions and every possible audio transition remain untested.

On 29 November 2026, the maintainer selected a new pair: `A Bright New Day.mp3` for world loading and `Welcome to Your Adventure.mp3` for the initial theme. `create-loading-assets.js music` produced a 6,952,340-byte package with SHA-256 `0d119ad64e85918d10494015e13fd08a6acb1d6fc9ecf1bc1b617946746c670d`. That exact package is included under `release/` and selected in the maintainer's ignored local configuration. Both source files remain in Downloads and are not published. The conversion and package build passed, but the new pair has not yet been heard in a real-game run.

On Windows, install FFmpeg and s3pe/s3pi, then run this single command from the repository root. The first input is world-loading audio; the second is initial-theme audio. The wrapper downloads the pinned encoder, converts, builds in a new ignored directory, and selects the package in local configuration when available:

```powershell
node .\scripts\create-loading-assets.js music "C:\path\to\world-loading.wav" "C:\path\to\initial-theme.mp3"
```

The individual commands remain available for debugging an encoding stage:

```powershell
node .\scripts\download-ealayer3.js
node .\scripts\encode-loading-music.js "C:\path\to\loading.mp3" "C:\path\to\theme.mp3"
node .\scripts\configure-loading-music.js .\artifacts\loading-music\TS3MultiplayerLoadingMusic.package
```

The downloader pins the original EALayer3 0.6.2 archive and encoder hashes. The builder verifies that encoder, normalizes each source to 44.1 kHz stereo MPEG-1 Layer III with FFmpeg, creates SNS/SNR pairs, then builds the four-resource package with s3pi and the .NET Framework compiler. The one-command wrapper creates a separate output directory for each build; direct use of `encode-loading-music.js` preserves an existing package. `TS3_S3PE_DIR` can point to a non-default s3pe installation. Start the server and clients normally after configuring the same package on every client and generating a matching server compatibility manifest. For a dedicated server, pass a compatibility file generated from a client with the same package; see `NETWORK-AND-SERVER.md`.

The source MP3s and intermediate audio remain local; only the selected encoded package is published in `release/`. Contributors should supply music they have rights to use. A music package changes the compatibility fingerprint, so an already active room should be restarted as a new session.

## Practical replacement path

Create a separate default-replacement `.package` containing **your own encoded** `.sns` and `.snr` under the exact loading TGI pair above. Use the theme pair as well if the initial theme should change. Keep the original `AUDTUN` definitions for the first experiment: their links already point to those IDs. Do not modify or redistribute `FullBuild1.package`. A replacement package can be removed without changing the game installation.

The [music replacement author](https://modthesims.info/d/661824/fashion-music-replacement-for-the-sims-3.html) shipped a base-game-compatible Main Theme/Loading package, built with s3pe and EA Layer 3. The [custom music tutorial and follow-up discussion](https://modthesims.info/t/593707) describe exporting stereo audio at 44.1 kHz, encoding it to the game's `.sns`/`.snr` format, importing those two resources into a package with matching TGI, and testing looping and transitions. Other creators report distortion or crashes from incorrect encoding or headers. Test with a short original or licensed track in a disposable profile before shipping music. The ordinary `Documents/Electronic Arts/The Sims 3/Custom Music` folder is for the in-game custom radio channel; it does not by itself replace loading audio.

Replacing the existing loading sample gives one selected track at a time. Multiple new tracks in the loading playlist require a separate experiment: a [mod author reports](https://modthesims.info/t/593707) that edits to the non-radio `AUDTUN` playlists were not reliably honored. Do not claim random rotation until it is demonstrated in this build.

## Integrating with this project

The launcher creates a clean temporary Documents profile. Personal Mods and external loading-music mods are **not** imported into a multiplayer session. The configured package is explicitly allowlisted and hash-checked. Keep the server's initial save unchanged; music is a client asset, not save content. Validate both the initial theme and `-worldFile` world loading, because the latter skips save selection but does not eliminate loading.
