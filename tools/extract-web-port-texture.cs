using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;

// Extracts one texture from an installed TS3 package for local browser rendering.
// The output belongs in ignored artifacts/, never in a distributable build.
class ExtractWebPortTexture {
    static int Main(string[] args) {
        if (args.Length != 2) { Console.Error.WriteLine("Usage: extractor PACKAGE OUTPUT_DDS"); return 2; }
        AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) => {
            string name = new AssemblyName(eventArgs.Name).Name + ".dll";
            string file = Path.Combine(@"C:\Program Files\s3pe", name);
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        IPackage package = Package.OpenPackage(0, Path.GetFullPath(args[0]), false);
        try {
            int examined = 0;
            foreach (IResourceIndexEntry entry in package.GetResourceList) {
                if (entry.ResourceType != 0x00B2D882) continue; // TS3 IMG resource
                examined++;
                try {
                    using (Stream input = ((Package)package).GetResource(entry)) {
                        if (input.Length < 128 || input.Length > 16 * 1024 * 1024) continue;
                        byte[] bytes = new byte[input.Length];
                        int offset = 0;
                        while (offset < bytes.Length) {
                            int read = input.Read(bytes, offset, bytes.Length - offset);
                            if (read == 0) break;
                            offset += read;
                        }
                        if (offset != bytes.Length || bytes[0] != 'D' || bytes[1] != 'D' || bytes[2] != 'S' || bytes[3] != ' ') continue;
                        string format = System.Text.Encoding.ASCII.GetString(bytes, 84, 4);
                        if (format != "DXT1" && format != "DXT3" && format != "DXT5") continue;
                        uint height = BitConverter.ToUInt32(bytes, 12);
                        uint width = BitConverter.ToUInt32(bytes, 16);
                        if (width == 0 || height == 0 || width > 4096 || height > 4096) continue;
                        File.WriteAllBytes(args[1], bytes);
                        Console.WriteLine("type={0:X8} group={1:X8} instance={2:X16} width={3} height={4} format={5} bytes={6} examined={7}", entry.ResourceType, entry.ResourceGroup, entry.Instance, width, height, format, bytes.Length, examined);
                        return 0;
                    }
                } catch (Exception ex) {
                    Console.Error.WriteLine("Skipping {0:X16}: {1}", entry.Instance, ex.Message);
                }
            }
            Console.Error.WriteLine("No supported DDS texture found; IMG entries examined: {0}", examined);
            return 1;
        } finally { Package.ClosePackage(0, package); }
    }
}
