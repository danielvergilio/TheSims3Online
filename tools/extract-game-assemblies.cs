using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Reflection;
using s3pi.Interfaces;
using s3pi.Package;

class ExtractGameAssemblies
{
    static int Main(string[] args)
    {
        bool extractAll = args.Length == 3 && args[2] == "--all";
        if (!extractAll && (args.Length < 4 || args.Length % 2 != 0))
        {
            Console.Error.WriteLine("Uso: ExtractGameAssemblies PACKAGE OUTPUT_DIR --all | INSTANCE_HEX ASSEMBLY_NAME [...]");
            return 2;
        }
        AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) =>
        {
            string directory = Environment.GetEnvironmentVariable("TS3_S3PE_DIR") ?? @"C:\Program Files\s3pe";
            string file = Path.Combine(directory, new AssemblyName(eventArgs.Name).Name + ".dll");
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        string outputDirectory = Path.GetFullPath(args[1]);
        Directory.CreateDirectory(outputDirectory);
        IPackage package = Package.OpenPackage(0, Path.GetFullPath(args[0]), false);
        try
        {
            List<KeyValuePair<ulong, string>> selected = new List<KeyValuePair<ulong, string>>();
            if (extractAll)
            {
                foreach (IResourceIndexEntry entry in package.GetResourceList)
                    if (entry.ResourceType == 0x073FAA07 && entry.ResourceGroup == 0)
                        selected.Add(new KeyValuePair<ulong, string>(entry.Instance, "S3SA"));
                if (selected.Count == 0) throw new InvalidDataException("Nenhum S3SA encontrado no package");
            }
            else for (int index = 2; index < args.Length; index += 2)
                selected.Add(new KeyValuePair<ulong, string>(
                    ulong.Parse(args[index], NumberStyles.HexNumber, CultureInfo.InvariantCulture), args[index + 1]));
            foreach (KeyValuePair<ulong, string> item in selected)
            {
                ulong instance = item.Key;
                string expectedName = item.Value;
                IResourceIndexEntry found = null;
                foreach (IResourceIndexEntry entry in package.GetResourceList)
                {
                    if (entry.ResourceType != 0x073FAA07 || entry.ResourceGroup != 0 || entry.Instance != instance) continue;
                    if (found != null) throw new InvalidDataException("S3SA duplicado: " + instance.ToString("X16"));
                    found = entry;
                }
                if (found == null) throw new FileNotFoundException("S3SA ausente: " + instance.ToString("X16"));
                byte[] bytes;
                using (Stream input = ((Package)package).GetResource(found))
                {
                    ScriptResource.ScriptResource resource = new ScriptResource.ScriptResource(0, input);
                    BinaryReader assembly = resource.Assembly;
                    assembly.BaseStream.Position = 0;
                    using (MemoryStream buffer = new MemoryStream())
                    {
                        assembly.BaseStream.CopyTo(buffer);
                        bytes = buffer.ToArray();
                    }
                }
                if (bytes.Length < 64 || bytes[0] != 'M' || bytes[1] != 'Z')
                    throw new InvalidDataException("Assembly PE invalido: " + expectedName);
                string fileName = Path.Combine(outputDirectory, instance.ToString("X16") + ".dll");
                if (File.Exists(fileName))
                {
                    byte[] existing = File.ReadAllBytes(fileName);
                    if (existing.Length != bytes.Length) throw new IOException("DLL existente diferente: " + fileName);
                    for (int offset = 0; offset < bytes.Length; offset++)
                        if (existing[offset] != bytes[offset]) throw new IOException("DLL existente diferente: " + fileName);
                }
                else using (FileStream output = new FileStream(fileName, FileMode.CreateNew, FileAccess.Write))
                    output.Write(bytes, 0, bytes.Length);
                Console.WriteLine(expectedName + " " + instance.ToString("X16") + " " + bytes.Length);
            }
        }
        finally { Package.ClosePackage(0, package); }
        return 0;
    }
}
