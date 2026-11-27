using System;
using System.Reflection;
class InspectAssemblyNames {
    static int Main(string[] args) {
        foreach (string p in args) {
            AssemblyName n = AssemblyName.GetAssemblyName(p);
            Console.WriteLine("{0} {1} {2}", n.Name, n.Version, p);
        }
        return 0;
    }
}
