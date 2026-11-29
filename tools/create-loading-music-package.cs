using System;
using System.IO;
using System.Collections.Generic;
using s3pi.Interfaces;
using s3pi.Package;

class AudioKey : IResourceKey {
    public uint ResourceType { get; set; }
    public uint ResourceGroup { get; set; }
    public ulong Instance { get; set; }
    public bool Equals(IResourceKey x, IResourceKey y) { return x.ResourceType == y.ResourceType && x.ResourceGroup == y.ResourceGroup && x.Instance == y.Instance; }
    public int GetHashCode(IResourceKey value) { return value.ResourceType.GetHashCode() ^ value.ResourceGroup.GetHashCode() ^ value.Instance.GetHashCode(); }
    public bool Equals(IResourceKey other) { return other != null && Equals(this, other); }
    public int CompareTo(IResourceKey other) { int v = ResourceType.CompareTo(other.ResourceType); if (v != 0) return v; v = ResourceGroup.CompareTo(other.ResourceGroup); return v != 0 ? v : Instance.CompareTo(other.Instance); }
}

class CreateLoadingMusicPackage {
    static int Main(string[] args) {
        if (args.Length != 5 || File.Exists(args[4])) {
            Console.Error.WriteLine("Usage: create-loading-music-package.exe LOADING.sns LOADING.snr THEME.sns THEME.snr NEW.package");
            return 2;
        }
        IPackage package = Package.NewPackage(0);
        var streams = new List<Stream>();
        try {
            Add(package, streams, args[0], 0x01EEF63A, 0x8CB37E834E9197EDUL);
            Add(package, streams, args[1], 0x01A527DB, 0x8CB37E834E9197EDUL);
            Add(package, streams, args[2], 0x01EEF63A, 0x5F25B76F5ABC0A0BUL);
            Add(package, streams, args[3], 0x01A527DB, 0x5F25B76F5ABC0A0BUL);
            package.SaveAs(Path.GetFullPath(args[4]));
        } finally {Package.ClosePackage(0, package); foreach (Stream stream in streams) stream.Dispose();}
        Console.WriteLine("Created loading/theme audio override with four _AUD resources.");
        return 0;
    }
    static void Add(IPackage package, List<Stream> streams, string source, uint type, ulong instance) {
        Stream stream = File.OpenRead(source);
        streams.Add(stream);
        package.AddResource(new AudioKey {ResourceType = type, ResourceGroup = 0x001407EC, Instance = instance}, stream, false);
    }
}
