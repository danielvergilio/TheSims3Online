using System;
using System.Reflection;
class InspectS3piApi {
    static void Main() {
        foreach (string path in new [] { @"C:\Program Files\s3pe\s3pi.Interfaces.dll", @"C:\Program Files\s3pe\s3pi.Package.dll", @"C:\Program Files\s3pe\s3pi.ScriptResource.dll", @"C:\Program Files\s3pe\s3pi.NameMapResource.dll" }) {
            Assembly assembly = Assembly.LoadFrom(path);
            foreach (Type type in assembly.GetExportedTypes()) {
                if (type.FullName.IndexOf("NameMap", StringComparison.OrdinalIgnoreCase) < 0) continue;
                Console.WriteLine(type.FullName);
                foreach (MethodInfo m in type.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)) Console.WriteLine("  " + m);
                foreach (ConstructorInfo c in type.GetConstructors()) Console.WriteLine("  " + c);
            }
        }
    }
}
