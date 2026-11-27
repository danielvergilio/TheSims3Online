using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Web.Script.Serialization;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Interactions;
using Sims3.Gameplay.Interfaces;
using Sims3.Gameplay.Socializing;
using Sims3.SimIFace;

// Metadata only: no game constructor, object allocation, callback, interaction
// factory or simulation API is executed by this inventory.
internal static class InteractionCoverageHarness
{
    private static string sReferences;
    private static readonly Dictionary<Type, Shape> Shapes = new Dictionary<Type, Shape>();
    private static readonly List<object> Errors = new List<object>();
    private static readonly List<PendingField> Pending = new List<PendingField>();

    private sealed class PendingField { public Dictionary<string, object> Row; public Shape Shape; }

    private sealed class Shape
    {
        public readonly SortedDictionary<string, string> Issues = new SortedDictionary<string, string>();
        public readonly List<KeyValuePair<string, Shape>> Children = new List<KeyValuePair<string, Shape>>();
        public void Issue(string category, string path) { if (!Issues.ContainsKey(category)) Issues.Add(category, path); }
        public void Merge(Shape child, string prefix)
        {
            Children.Add(new KeyValuePair<string, Shape>(prefix, child));
            foreach (KeyValuePair<string, string> item in child.Issues) Issue(item.Key, prefix + item.Value);
        }
    }

    public static int Main(string[] args)
    {
        try
        {
            sReferences = args[0];
            AppDomain.CurrentDomain.AssemblyResolve += Resolve;
            AppDomain.CurrentDomain.ReflectionOnlyAssemblyResolve += ResolveMetadata;
            InteractionCoverageTypeUniverse.References = sReferences;
            Inventory();
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }

    private static Assembly Resolve(object sender, ResolveEventArgs args)
    {
        string file = Path.Combine(sReferences, new AssemblyName(args.Name).Name + ".dll");
        return File.Exists(file) ? Assembly.LoadFrom(file) : null;
    }

    private static Assembly ResolveMetadata(object sender, ResolveEventArgs args)
    {
        string file = Path.Combine(sReferences, new AssemblyName(args.Name).Name + ".dll");
        return File.Exists(file) ? Assembly.ReflectionOnlyLoadFrom(file) : Assembly.ReflectionOnlyLoad(args.Name);
    }

    private static string Name(Type type) { return type.FullName ?? type.ToString(); }
    private static Dictionary<string, object> Row(params object[] pairs)
    {
        Dictionary<string, object> row = new Dictionary<string, object>();
        for (int i = 0; i < pairs.Length; i += 2) row.Add((string)pairs[i], pairs[i + 1]);
        return row;
    }

    private static bool ExactScalar(Type type)
    {
        return type == typeof(string) || type == typeof(bool) || type == typeof(char) || type == typeof(float) || type == typeof(double) ||
            type == typeof(decimal) || type == typeof(byte) || type == typeof(sbyte) || type == typeof(short) || type == typeof(ushort) ||
            type == typeof(int) || type == typeof(uint) || type == typeof(long) || type == typeof(ulong) || type == typeof(Vector2) ||
            type == typeof(Vector3) || type == typeof(ResourceKey) || type == typeof(ObjectGuid) || type == typeof(GameObjectHit);
    }

    private static Shape Describe(Type type)
    {
        Shape cached;
        if (Shapes.TryGetValue(type, out cached)) return cached;
        Shape shape = new Shape();
        // Publish a placeholder before visiting children. The fixed-point pass
        // below propagates blockers across cycles without losing their identity.
        Shapes.Add(type, shape);
        try
        {
            if (ExactScalar(type) || typeof(IGameObject).IsAssignableFrom(type) || typeof(SimDescription).IsAssignableFrom(type) || typeof(Relationship).IsAssignableFrom(type)) return shape;
            if (typeof(Household).IsAssignableFrom(type)) { shape.Issue("player-household-only", ""); return shape; }
            if (type.IsEnum)
            {
                if (!InteractionCoverageSelection.ClosedAllowed(type)) shape.Issue("unsupported-enum-assembly", "");
                return shape;
            }
            Type nullable = type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Nullable<>) ? type.GetGenericArguments()[0] : null;
            if (nullable != null) { shape.Merge(Describe(nullable), "nullable:"); return shape; }
            if (typeof(Delegate).IsAssignableFrom(type)) { shape.Issue("executable-callback", ""); return shape; }
            if (typeof(InteractionDefinition).IsAssignableFrom(type)) { shape.Issue("nested-definition-reference", ""); return shape; }
            if (typeof(InteractionInstance).IsAssignableFrom(type)) { shape.Issue("executor-reference", ""); return shape; }
            if (type == typeof(object) || type.IsInterface || type.IsAbstract)
            { shape.Issue("runtime-polymorphism", ""); return shape; }
            if (!InteractionCoverageSelection.ClosedAllowed(type))
            { shape.Issue(type.ContainsGenericParameters ? "open-generic-schema" : "unsupported-assembly-or-type", ""); return shape; }
            if (type.IsArray)
            {
                if (type.GetArrayRank() != 1) shape.Issue("unsupported-array-rank", "");
                shape.Merge(Describe(type.GetElementType()), "[]:"); return shape;
            }
            if (InteractionCoverageSelection.List(type) || InteractionCoverageSelection.Dictionary(type))
            {
                if (!type.IsGenericType) shape.Issue("runtime-polymorphism", "untyped-collection:");
                else
                {
                    Type[] args = type.GetGenericArguments();
                    for (int i = 0; i < args.Length; ++i) shape.Merge(Describe(args[i]), "item" + i + ":");
                }
                return shape;
            }
            if (!InteractionCoverageSelection.Passive(type))
            {
                string category = InteractionCoverageSelection.Factory(type) ? "runtime-resource-as-data" :
                    (type.Assembly.GetName().Name == "mscorlib" || type.Assembly.GetName().Name == "System" ? "unsupported-framework-record" : "nonpassive-record");
                shape.Issue(category, ""); return shape;
            }
            try
            {
                foreach (FieldInfo field in InteractionCoverageSelection.Fields(type, false))
                    shape.Merge(Describe(field.FieldType), field.Name + ".");
            }
            catch (Exception ex) { shape.Issue("record-schema-error", ex.GetType().Name + ":" + ex.Message); }
            return shape;
        }
        catch (Exception ex)
        {
            shape.Issue("metadata-resolution-error", ex.GetType().Name + ":" + ex.Message);
            return shape;
        }
    }

    private static void FinishShapes()
    {
        bool changed;
        do
        {
            changed = false;
            foreach (Shape parent in Shapes.Values)
                foreach (KeyValuePair<string, Shape> child in parent.Children)
                    // A parent can also be its own child; enumerate a snapshot.
                    foreach (KeyValuePair<string, string> issue in new List<KeyValuePair<string, string>>(child.Value.Issues))
                        if (!parent.Issues.ContainsKey(issue.Key))
                        { parent.Issue(issue.Key, child.Key + issue.Value); changed = true; }
        } while (changed);
        foreach (PendingField pending in Pending)
        {
            List<object> issues = new List<object>();
            string status = pending.Shape.Issues.Count == 0 ? "declared-supported" : "runtime-dependent";
            foreach (KeyValuePair<string, string> issue in pending.Shape.Issues)
            {
                issues.Add(Row("category", issue.Key, "path", issue.Value));
                if (issue.Key != "runtime-polymorphism" && issue.Key != "player-household-only") status = "rejected-when-populated";
            }
            pending.Row["status"] = status;
            pending.Row["issues"] = issues;
        }
    }

    private static List<FieldInfo> RawFields(Type type, bool interaction)
    {
        List<FieldInfo> fields = new List<FieldInfo>();
        for (Type current = type; current != null && current != typeof(object); current = current.BaseType)
        {
            if (interaction && InteractionCoverageSelection.Infrastructure(current)) break;
            foreach (FieldInfo field in current.GetFields(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly))
                if (!field.IsStatic) fields.Add(field);
        }
        fields.Sort(delegate(FieldInfo a, FieldInfo b) { return String.CompareOrdinal(Name(a.DeclaringType) + "." + a.Name, Name(b.DeclaringType) + "." + b.Name); });
        return fields;
    }

    private static void Inventory()
    {
        List<object> types = new List<object>();
        List<object> assemblies = new List<object>();
        foreach (string assemblyName in new string[] { "Sims3GameplaySystems", "Sims3GameplayObjects", "Sims3StoreObjects" })
        {
            Assembly assembly = Assembly.ReflectionOnlyLoadFrom(Path.Combine(sReferences, assemblyName + ".dll"));
            Type[] all;
            int unresolved = 0;
            try { all = assembly.GetTypes(); }
            catch (ReflectionTypeLoadException ex)
            {
                all = ex.Types;
                foreach (Exception failure in ex.LoaderExceptions) Errors.Add(Row("assembly", assemblyName, "error", failure.Message));
                foreach (Type entry in all) if (entry == null) ++unresolved;
            }
            assemblies.Add(Row("name", assemblyName, "metadataTypeSlots", all.Length, "unresolvedTypeSlots", unresolved));
            Array.Sort(all, delegate(Type a, Type b) { return String.CompareOrdinal(a == null ? "" : Name(a), b == null ? "" : Name(b)); });
            foreach (Type type in all)
            {
                if (type == null) continue;
                bool instance = typeof(InteractionInstance).IsAssignableFrom(type);
                bool definition = typeof(InteractionDefinition).IsAssignableFrom(type);
                if (!instance && !definition) continue;
                List<object> fields = new List<object>();
                string schemaError = null;
                HashSet<string> selected = new HashSet<string>();
                try
                {
                    foreach (FieldInfo field in InteractionCoverageSelection.Fields(type, instance))
                        selected.Add(Name(field.DeclaringType) + ":" + field.Name);
                }
                catch (Exception ex) { schemaError = ex.GetType().Name + ": " + ex.Message; }
                try
                {
                    foreach (FieldInfo field in RawFields(type, instance))
                    {
                        string selection = instance && !InteractionCoverageSelection.Data(field) ?
                            (typeof(InteractionDefinition).IsAssignableFrom(field.FieldType) ? "factory-definition-alias" : "factory-runtime") : "data";
                        Shape shape = selection == "data" ? Describe(field.FieldType) : new Shape();
                        Dictionary<string, object> row = Row("owner", Name(field.DeclaringType), "name", field.Name, "type", Name(field.FieldType),
                            "selection", selection, "selectedByProductionSchema", selected.Contains(Name(field.DeclaringType) + ":" + field.Name),
                            "status", selection == "data" ? "pending" : "preserved-local-requires-input-review", "issues", new List<object>());
                        fields.Add(row);
                        if (selection == "data") Pending.Add(new PendingField { Row = row, Shape = shape });
                    }
                }
                catch (Exception ex) { schemaError = (schemaError == null ? "" : schemaError + " | ") + "field inventory: " + ex; }
                types.Add(Row("name", Name(type), "assembly", assemblyName, "family", type.Namespace ?? "", "kind", instance ? "instance" : "definition",
                    "abstract", type.IsAbstract, "openGeneric", type.ContainsGenericParameters, "schemaError", schemaError, "fields", fields));
            }
        }
        FinishShapes();
        JavaScriptSerializer json = new JavaScriptSerializer(); json.MaxJsonLength = Int32.MaxValue;
        Console.WriteLine(json.Serialize(Row("assemblies", assemblies, "types", types, "metadataErrors", Errors,
            "method", "Static metadata traversal using production field selection and passive type policy; no constructors or simulator execution.",
            "caveats", new string[] { "Structural compatibility is not execution validation.", "Reference values may be null, and polymorphic values require a live value to classify.",
                "Preserved runtime fields can contain inputs assigned after factory configuration and require call-site review.", "Collection length, graph depth, object identity and semantic reference availability require runtime validation.",
                "Recursive passive record blockers are propagated to a fixed point across metadata type cycles; populated graph shape and values still require runtime validation." })));
    }
}
