using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Collections.Generic;
using s3pi.Interfaces;
using s3pi.Package;

class InventoryLoadingImages {
    static ulong Fnv64(string value) {
        ulong hash = 14695981039346656037UL;
        foreach (byte b in Encoding.UTF8.GetBytes(value.ToLowerInvariant())) unchecked {hash = (hash * 1099511628211UL) ^ b;}
        return hash;
    }
    static int Main(string[] args) {
        if (args.Length < 3 || args.Length > 4) {Console.Error.WriteLine("Usage: inventory-loading-images.exe S3PE_DIR PACKAGE OUTPUT_DIR [--targeted]"); return 2;}
        string library = args[0];
        AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
            string file = Path.Combine(library, new AssemblyName(e.Name).Name + ".dll");
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        var names = new Dictionary<ulong, string>();
        foreach (string name in new string[] {"AppLoadingScreen", "GameLoadingScreen", "DefaultLoadGameScreen",
            "DefaultNewGameLoadScreen", "DefaultTravelLoadScreen", "GameEntryMainMenu", "World_Loading_SunsetValley",
            "ep9_world_loading_screen", "bg_world_loading_screen", "GameLoadingScreenBG"})
            names[Fnv64(name)] = name;
        names[0x669268737422DD4FUL] = "AppRootBackground";
        names[0x69694178E8DA7A51UL] = "AppLocalizedLogo";
        names[0xFC7992143A350C5BUL] = "GameRootBackground";
        names[0x746BC3B0B07111C6UL] = "GamePanelBackground";
        names[0xB30E1263C4BA8F18UL] = "TheSims3OnlineLoadingArt";
        Directory.CreateDirectory(args[2]);
        IPackage package = Package.OpenPackage(0, Path.GetFullPath(args[1]), false);
        int images = 0;
        try {
            foreach (IResourceIndexEntry entry in package.GetResourceList) {
                string name;
                bool named = names.TryGetValue(entry.Instance, out name);
                bool image = entry.ResourceType == 0x2F7D0004 || entry.ResourceType == 0x2F7D0002;
                if (args.Length == 4 && args[3] == "--targeted" && !named) continue;
                if (!image && !named) continue;
                if (image) images++;
                if (!named && entry.Memsize < 100000 && (args.Length < 4 || args[3] != "--all")) continue;
                Stream resource = ((Package)package).GetResource(entry);
                if (resource == null) {Console.WriteLine("Missing resource stream: {0:X16}", entry.Instance); continue;}
                using (Stream stream = resource)
                using (MemoryStream copy = new MemoryStream()) {
                    stream.CopyTo(copy);
                    byte[] bytes = copy.ToArray();
                    string signature = bytes.Length >= 8 ? BitConverter.ToString(bytes, 0, 8) : "short";
                    Console.WriteLine("{0:X8}-{1:X8}-{2:X16} name={3} bytes={4} sig={5}", entry.ResourceType,
                        entry.ResourceGroup, entry.Instance, named ? name : "?", bytes.Length, signature);
                    if (named && entry.ResourceType == 0x025C95B6)
                        File.WriteAllBytes(Path.Combine(args[2], name + ".xml"), bytes);
                    if (image && bytes.Length >= 8 && bytes[0] == 0x89 && bytes[1] == 0x50 &&
                        (named || bytes.Length > 200000))
                        File.WriteAllBytes(Path.Combine(args[2], entry.Instance.ToString("X16") + ".png"), bytes);
                    else if (image && named) File.WriteAllBytes(Path.Combine(args[2], entry.Instance.ToString("X16") + ".bin"), bytes);
                }
            }
        } finally {Package.ClosePackage(0, package);}
        Console.WriteLine("Total image resources: " + images);
        return 0;
    }
}
