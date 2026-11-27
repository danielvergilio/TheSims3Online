using System;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;
using ScriptResource;

class Key : IResourceKey {
    public uint ResourceType { get; set; }
    public uint ResourceGroup { get; set; }
    public ulong Instance { get; set; }
    public bool Equals(IResourceKey x, IResourceKey y) { return x.ResourceType == y.ResourceType && x.ResourceGroup == y.ResourceGroup && x.Instance == y.Instance; }
    public int GetHashCode(IResourceKey value) { return value.ResourceType.GetHashCode() ^ value.ResourceGroup.GetHashCode() ^ value.Instance.GetHashCode(); }
    public bool Equals(IResourceKey other) { return other != null && Equals(this, other); }
    public int CompareTo(IResourceKey other) { int v = ResourceType.CompareTo(other.ResourceType); if (v != 0) return v; v = ResourceGroup.CompareTo(other.ResourceGroup); return v != 0 ? v : Instance.CompareTo(other.Instance); }
}
class CreateProbePackage {
    static ulong Fnv64(string name) {
        ulong hash = 14695981039346656037UL;
        foreach (byte b in System.Text.Encoding.UTF8.GetBytes(name.ToLowerInvariant())) { unchecked { hash *= 1099511628211UL; hash ^= b; } }
        return hash;
    }
    static int Main(string[] args) {
        AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
            string directory = Environment.GetEnvironmentVariable("TS3_S3PE_DIR") ?? @"C:\Program Files\s3pe";
            string file = Path.Combine(directory, new AssemblyName(e.Name).Name + ".dll");
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        return Build(args);
    }
    static int Build(string[] args) {
        if ((args.Length != 3 && args.Length != 4) || File.Exists(args[2])) { Console.Error.WriteLine("Expected DLL XML NEW_PACKAGE [TYPE_NAME]"); return 2; }
        string typeName = args.Length == 4 ? args[3] : "TS3MultiplayerObservation.Bootstrap";
        ulong instance = Fnv64(typeName);
        IPackage package = Package.NewPackage(0);
        try {
            ScriptResource.ScriptResource script = new ScriptResource.ScriptResource(0, null);
            NameMapResource.NameMapResource names = new NameMapResource.NameMapResource(0, null);
            names.Add(instance, typeName);
            using (BinaryReader reader = new BinaryReader(File.OpenRead(args[0])))
            using (Stream xml = File.OpenRead(args[1])) {
                script.Assembly = reader;
                package.AddResource(new Key { ResourceType = 0x073FAA07, ResourceGroup = 0, Instance = instance }, script.Stream, false);
                package.AddResource(new Key { ResourceType = 0x0333406C, ResourceGroup = 0, Instance = instance }, xml, false);
                package.AddResource(new Key { ResourceType = 0x0166038C, ResourceGroup = 0, Instance = 0 }, names.Stream, false);
                package.SaveAs(Path.GetFullPath(args[2]));
            }
        } finally { Package.ClosePackage(0, package); }
        Console.WriteLine("PACKAGE criado instance={0:X16}", instance);
        return 0;
    }
}
