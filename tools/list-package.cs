using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;
class ListPackage {
    static int Main(string[] args) {
        AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => { string p = Path.Combine(@"C:\Program Files\s3pe", new AssemblyName(e.Name).Name + ".dll"); return File.Exists(p) ? Assembly.LoadFrom(p) : null; };
        return Run(args[0]);
    }
    static int Run(string path) {
        IPackage package = Package.OpenPackage(0, Path.GetFullPath(path), false);
        try { foreach (IResourceIndexEntry e in package.GetResourceList) {
            Console.WriteLine("{0:X8}-{1:X8}-{2:X16} size={3}", e.ResourceType, e.ResourceGroup, e.Instance, e.Memsize);
            if (e.ResourceType == 0x0333406c) using (Stream s = ((Package)package).GetResource(e)) using (StreamReader reader = new StreamReader(s)) Console.WriteLine("XML: " + reader.ReadToEnd());
        } }
        finally { Package.ClosePackage(0, package); }
        return 0;
    }
}
