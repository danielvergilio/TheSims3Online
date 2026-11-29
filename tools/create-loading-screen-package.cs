using System;
using System.IO;
using System.Text;
using System.Xml;
using System.Collections.Generic;
using s3pi.Interfaces;
using s3pi.Package;

class LoadingScreenKey : IResourceKey {
    public uint ResourceType { get; set; }
    public uint ResourceGroup { get; set; }
    public ulong Instance { get; set; }
    public bool Equals(IResourceKey x, IResourceKey y) { return x.ResourceType == y.ResourceType && x.ResourceGroup == y.ResourceGroup && x.Instance == y.Instance; }
    public int GetHashCode(IResourceKey value) { return value.ResourceType.GetHashCode() ^ value.ResourceGroup.GetHashCode() ^ value.Instance.GetHashCode(); }
    public bool Equals(IResourceKey other) { return other != null && Equals(this, other); }
    public int CompareTo(IResourceKey other) { int v = ResourceType.CompareTo(other.ResourceType); if (v != 0) return v; v = ResourceGroup.CompareTo(other.ResourceGroup); return v != 0 ? v : Instance.CompareTo(other.Instance); }
}

class CreateLoadingScreenPackage {
    const string ArtKey = "2f7d0004:00000000:b30e1263c4ba8f18";
    static XmlDocument ReadLayout(IPackage source, ulong instance) {
        foreach (IResourceIndexEntry entry in source.GetResourceList) {
            if (entry.ResourceType != 0x025C95B6 || entry.ResourceGroup != 0 || entry.Instance != instance) continue;
            using (Stream stream = ((Package)source).GetResource(entry)) {
                XmlDocument document = new XmlDocument();
                document.Load(stream);
                return document;
            }
        }
        throw new Exception("Missing loading layout " + instance.ToString("X16"));
    }
    static XmlElement Require(XmlNode parent, string xpath) {
        XmlElement element = parent.SelectSingleNode(xpath) as XmlElement;
        if (element == null) throw new Exception("Missing layout node: " + xpath);
        return element;
    }
    static void AddBytes(IPackage package, List<Stream> streams, uint type, ulong instance, byte[] bytes) {
        MemoryStream stream = new MemoryStream(bytes, false);
        streams.Add(stream);
        package.AddResource(new LoadingScreenKey {ResourceType = type, ResourceGroup = 0, Instance = instance}, stream, false);
    }
    static byte[] ToBytes(XmlDocument document) {
        using (MemoryStream stream = new MemoryStream()) {
            XmlWriterSettings settings = new XmlWriterSettings { Encoding = new UTF8Encoding(false), Indent = true, IndentChars = "  " };
            using (XmlWriter writer = XmlWriter.Create(stream, settings)) document.Save(writer);
            return stream.ToArray();
        }
    }
    static void Hide(XmlElement control) {
        XmlElement flags = Require(control, "prop[@name='WindowFlags']");
        string current = flags.GetAttribute("value");
        uint value = Convert.ToUInt32(current.StartsWith("0x") ? current.Substring(2) : current, 16);
        flags.SetAttribute("value", "0x" + (value & ~1U).ToString("x8"));
    }
    static int Main(string[] args) {
        if (args.Length != 3 || File.Exists(args[2])) {
            Console.Error.WriteLine("Usage: create-loading-screen-package.exe UI.package ART.png NEW.package");
            return 2;
        }
        IPackage ui = Package.OpenPackage(0, Path.GetFullPath(args[0]), false);
        IPackage output = Package.NewPackage(1);
        List<Stream> streams = new List<Stream>();
        try {
            XmlDocument app = ReadLayout(ui, 0x9370A6CB45C3FE86UL);
            XmlDocument game = ReadLayout(ui, 0x0E7EF0D39A302EE9UL);
            XmlElement gameRoot = Require(game, "/graph/object");
            XmlElement gameDrawable = Require(gameRoot, "prop[@name='FillDrawable']/object");
            Require(gameDrawable, "prop[@name='Image']").SetAttribute("key", ArtKey);
            XmlElement appRoot = Require(app, "/graph/object");
            XmlElement appFill = Require(appRoot, "prop[@name='FillDrawable']");
            appFill.RemoveAll();
            appFill.SetAttribute("name", "FillDrawable");
            appFill.SetAttribute("propid", "0xeec1b007");
            appFill.SetAttribute("type", "object");
            appFill.AppendChild(app.ImportNode(gameDrawable, true));
            XmlElement logo = Require(app, "//object[prop[@name='Comment' and @value='Localized Logo']]");
            Require(logo, "prop[@name='FillDrawable']/object/prop[@name='Image']").SetAttribute("key", "");
            Hide(Require(app, "//object[prop[@name='Comment' and @value='load_FX']]"));
            XmlElement panel = Require(game, "//object[prop[@name='Comment' and @value='Panel']]");
            Require(panel, "prop[@name='FillDrawable']/object/prop[@name='Image']/value").SetAttribute("key", "");
            XmlElement panelChildren = Require(panel, "prop[@name='Children']");
            int hidden = 0;
            foreach (XmlNode child in panelChildren.ChildNodes) {
                XmlElement control = child as XmlElement;
                if (control == null || control.Name != "object") continue;
                XmlElement comment = control.SelectSingleNode("prop[@name='Comment']") as XmlElement;
                string label = comment == null ? "" : comment.GetAttribute("value");
                if (control.GetAttribute("cls") == "FillBarController" || label == "Bar Container") continue;
                Hide(control);
                hidden++;
            }
            if (hidden != 10) throw new Exception("Unexpected world panel children: " + hidden);
            AddBytes(output, streams, 0x025C95B6, 0x9370A6CB45C3FE86UL, ToBytes(app));
            AddBytes(output, streams, 0x025C95B6, 0x0E7EF0D39A302EE9UL, ToBytes(game));
            AddBytes(output, streams, 0x2F7D0004, 0xB30E1263C4BA8F18UL, File.ReadAllBytes(args[1]));
            output.SaveAs(Path.GetFullPath(args[2]));
        } finally {
            Package.ClosePackage(1, output);
            Package.ClosePackage(0, ui);
            foreach (Stream stream in streams) stream.Dispose();
        }
        Console.WriteLine("Created loading-screen layout and image package.");
        return 0;
    }
}
