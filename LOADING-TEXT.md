# Loading-screen text

## What is verified

The supported Steam installation stores loading captions in two places:

- `Game/Bin/UI/UI.package` contains base-game `LoadingText` XML resource `0333406C-00000000-3D332A927FC91D86`. It lists ten localization keys, `Ui/Caption/LoadingText:Text1` through `Text10`.
- `GameData/Shared/Packages/FullBuild0.package` and `DeltaBuild0.package` contain English STBL `220557DA-00000000-000F16B00BA8342F`. Key `E24A8F7F8CCCA9A4` contains `Texture-Compositing Teddy Bears...`, observed in the actual multiplayer startup screen on 29 November 2026.

`UI.package` also contains separate `GameTips` XML lists and loading-caption lists for packs. Changing a status caption and changing a gameplay tip may require different entries. The project currently filters expansion discovery during its multiplayer process; identify the resource used by the specific screen before overriding it.

Run `node .\scripts\run-loading-text-inventory.js "C:\path\to\The Sims 3"` to inspect the equivalent resources in your installation. It uses s3pe/s3pi and the Windows .NET Framework C# compiler, and writes its findings to ignored `artifacts/loading-text/inventory.txt`. Set `TS3_S3PE_DIR` if needed. Other editions and languages may differ.

## Implementation path

Create a small client-side `.package` with the chosen replacement localization strings, or an explicit `LoadingText` list if changing which captions are selected. Do not modify or redistribute the game's original packages or full STBL. Add the custom package to the temporary profile's exact allowlist and `Resource.cfg`, include its hash in server/client compatibility, then test both initial startup and direct `-worldFile` loading. Keep new captions in English for this project, unless localization support is intentionally added.

This document identifies the resources but does not yet include a replacement package. The exact new wording and the intended screen phase are still to be chosen.

[The author of a Sims 3 loading-screen replacement](https://db.modthesims.info/d/518770/the-sims-3-loading-screen-replacement.html) reports using `LoadingText` XML overrides. The [SimsWiki STBL reference](https://db.modthesims.info/wiki.php?title=Sims_3:0x220557DA) describes the string-table format and language-specific instance IDs.
