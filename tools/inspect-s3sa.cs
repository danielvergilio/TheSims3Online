using System;
using System.IO;
using System.Reflection;

class InspectS3sa
{
    static int Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) => {
            string path = Path.Combine(@"C:\Program Files\s3pe", new AssemblyName(eventArgs.Name).Name + ".dll");
            return File.Exists(path) ? Assembly.LoadFrom(path) : null;
        };
        var asm = Assembly.LoadFrom(@"C:\Program Files\s3pe\s3pi.ScriptResource.dll");
        var type = asm.GetType("ScriptResource.ScriptResource", true);
        using (var input = File.OpenRead(args[0])) {
            var resource = Activator.CreateInstance(type, new object[] { 0, input });
            Console.WriteLine("Version={0} GameVersion={1} Unknown2={2}", type.GetProperty("Version").GetValue(resource, null), type.GetProperty("GameVersion").GetValue(resource, null), type.GetProperty("Unknown2").GetValue(resource, null));
            var prop = type.GetProperty("Assembly");
            var value = prop.GetValue(resource, null);
            Console.WriteLine("Property type: " + prop.PropertyType.FullName);
            Console.WriteLine("Value type: " + (value == null ? "null" : value.GetType().FullName));
            if (value != null) foreach (var p in value.GetType().GetProperties()) Console.WriteLine("Property: " + p.Name + " " + p.PropertyType.FullName);
            if (args.Length > 1) {
                var reader = (BinaryReader)value;
                reader.BaseStream.Position = 0;
                using (var output = new FileStream(args[1], FileMode.CreateNew, FileAccess.Write)) reader.BaseStream.CopyTo(output);
                Console.WriteLine("Extracted: " + args[1]);
            }
        }
        return 0;
    }
}
