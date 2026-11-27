using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;

class ExtractS3sa
{
    static int Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) => {
            string path = Path.Combine(@"C:\Program Files\s3pe", new AssemblyName(eventArgs.Name).Name + ".dll");
            return File.Exists(path) ? Assembly.LoadFrom(path) : null;
        };
        return Run(args);
    }

    static int Run(string[] args)
    {
        if (args.Length != 2) { Console.Error.WriteLine("Usage: extract-s3sa PACKAGE OUTPUT_DIR"); return 2; }
        string output = Path.GetFullPath(args[1]);
        Directory.CreateDirectory(output);
        var pkg = Package.OpenPackage(0, Path.GetFullPath(args[0]), false);
        int count = 0;
        try {
            foreach (IResourceIndexEntry entry in pkg.GetResourceList) {
                if (entry.ResourceType != 0x073FAA07) continue;
                string name = String.Format("{0:X8}-{1:X8}-{2:X16}.s3sa", entry.ResourceType, entry.ResourceGroup, entry.Instance);
                string path = Path.Combine(output, name);
                using (Stream input = ((Package)pkg).GetResource(entry))
                using (FileStream dest = new FileStream(path, FileMode.CreateNew, FileAccess.Write)) input.CopyTo(dest);
                Console.WriteLine(name);
                count++;
            }
        } finally { Package.ClosePackage(0, pkg); }
        Console.WriteLine("S3SA count: " + count);
        return 0;
    }
}
