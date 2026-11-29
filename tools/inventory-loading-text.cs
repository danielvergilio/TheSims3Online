using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;

class InventoryLoadingText {
    static int Main(string[] args) {
        if (args.Length < 2 || args.Length > 3) {Console.Error.WriteLine("Usage: inventory-loading-text.exe S3PE_DIR PACKAGE [--strings-only]"); return 2;}
        string library = args[0];
        AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
            string file = Path.Combine(library, new AssemblyName(e.Name).Name + ".dll");
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        IPackage package = Package.OpenPackage(0, Path.GetFullPath(args[1]), false);
        try {
            int tables = 0;
            foreach (IResourceIndexEntry entry in package.GetResourceList) {
                if (entry.ResourceType == 0x220557DA) {
                    tables++;
                    using (Stream stream = ((Package)package).GetResource(entry))
                    using (MemoryStream copy = new MemoryStream()) {
                        stream.CopyTo(copy);
                        byte[] bytes = copy.ToArray();
                        if (bytes.Length < 17 || System.Text.Encoding.ASCII.GetString(bytes, 0, 4) != "STBL") continue;
                        using (BinaryReader reader = new BinaryReader(new MemoryStream(bytes))) {
                            reader.BaseStream.Position = 7;
                            uint count = reader.ReadUInt32();
                            reader.BaseStream.Position = 17;
                            for (uint i = 0; i < count && reader.BaseStream.Position + 12 <= bytes.Length; ++i) {
                                ulong key = reader.ReadUInt64();
                                uint length = reader.ReadUInt32();
                                if (length > (bytes.Length - reader.BaseStream.Position) / 2) break;
                                string text = System.Text.Encoding.Unicode.GetString(reader.ReadBytes(checked((int)length * 2)));
                                if (text.IndexOf("Teddy Bears", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("Compositing", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("LoadingText", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("TheSims3Online", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("experimental", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("definitely be bugs", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                    text.IndexOf("Help us find them", StringComparison.OrdinalIgnoreCase) >= 0)
                                    Console.WriteLine("STBL {0:X8}-{1:X8}-{2:X16} key={3:X16} text={4}", entry.ResourceType, entry.ResourceGroup, entry.Instance, key, text);
                            }
                        }
                    }
                    continue;
                }
                if (args.Length == 3) continue;
                if (entry.ResourceType != 0x0333406C) continue;
                using (Stream stream = ((Package)package).GetResource(entry))
                using (StreamReader reader = new StreamReader(stream)) {
                    string body = reader.ReadToEnd();
                    if (body.IndexOf("LoadingText", StringComparison.OrdinalIgnoreCase) < 0 &&
                        body.IndexOf("GameTips", StringComparison.OrdinalIgnoreCase) < 0 &&
                        body.IndexOf("LoadingScreen", StringComparison.OrdinalIgnoreCase) < 0) continue;
                    Console.WriteLine("RESOURCE {0:X8}-{1:X8}-{2:X16} size={3}", entry.ResourceType, entry.ResourceGroup, entry.Instance, body.Length);
                    Console.WriteLine(body);
                }
            }
            Console.WriteLine("STBL tables: " + tables);
        } finally {Package.ClosePackage(0, package);}
        return 0;
    }
}
