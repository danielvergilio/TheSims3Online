using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.Serialization;

internal static class FactoryStateCodecHarness
{
    private static string sReferences;
    private static int sAssertions;

    public static int Main(string[] args)
    {
        try
        {
            sReferences = args[0];
            AppDomain.CurrentDomain.AssemblyResolve += Resolve;
            Run();
            Console.WriteLine("factory state codec: " + sAssertions + " assertions passed against extracted EA types");
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }

    private static Assembly Resolve(object sender, ResolveEventArgs args)
    {
        string file = Path.Combine(sReferences, new AssemblyName(args.Name).Name + ".dll");
        return File.Exists(file) ? Assembly.LoadFrom(file) : null;
    }

    private static void Require(bool value, string message)
    {
        ++sAssertions;
        if (!value) throw new Exception(message);
    }

    private static bool Contains(List<FieldInfo> fields, string name)
    {
        return fields.Exists(delegate(FieldInfo field) { return field.Name == name; });
    }

    private static FieldInfo Field(Type type, string name)
    {
        for (Type current = type; current != null; current = current.BaseType)
        {
            FieldInfo field = current.GetField(name, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly);
            if (field != null) return field;
        }
        throw new Exception("EA field missing: " + type.FullName + "." + name);
    }

    private sealed class ChoiceFixture
    {
        public List<object> SelectedObjects;
        public List<string> MenuPath;
        public int Count;
        public List<Sims3.Gameplay.Interactions.Stage> Stages;
        public Sims3.Gameplay.Interactions.Stage[] StageArray;
        public Dictionary<string, Sims3.Gameplay.Interactions.Stage> StageMap;
        public Action Completion;
        public List<Sims3.Gameplay.Actors.Sim.SwitchOutfitHelper> OutfitHelpers;
        public List<Sims3.SimIFace.ObjectSound> Sounds;
        public Sims3.Gameplay.Interactions.InteractionDefinition DefinitionAlias;
    }

    private static void Run()
    {
        FactoryStateCodecSelection.ValidatePolicy();
        Type fish = typeof(Sims3.Gameplay.Objects.Fishing.FishHere);
        Type attend = typeof(Sims3.Gameplay.Abstracts.RabbitHole.AttendClassInRabbitHole);
        List<FieldInfo> fishData = FactoryStateCodecSelection.Fields(fish, true);
        List<FieldInfo> attendData = FactoryStateCodecSelection.Fields(attend, true);
        Require(Field(fish, "mIndefiniteStage").FieldType == typeof(Sims3.Gameplay.Interactions.Stage), "FishHere stage metadata changed");
        Require(!Contains(fishData, "mIndefiniteStage"), "FishHere's locally configured stage must survive apply");
        Require(!Contains(attendData, "mDef"), "AttendClass's local primary-definition alias must survive apply");
        Require(Contains(fishData, "BaitSelected") && Contains(fishData, "BaitInfoSelected"), "FishHere bait choices must remain data");
        Require(Contains(fishData, "mIsAngler"), "FishHere trait data must not be lost with its stage");

        Type definition = typeof(Sims3.Gameplay.Abstracts.RabbitHole.AttendClassInRabbitHole.Definition);
        List<FieldInfo> definitionData = FactoryStateCodecSelection.Fields(definition, false);
        foreach (string name in new string[] { "mSkill", "mCost", "mDuration", "mHandleClassFinishedDelegate", "mOverrideInteractionName", "mBotsOnly", "mChipNeeded", "mFirstLevel", "MenuPath" })
            Require(Contains(definitionData, name), "Dynamic definition choice omitted: " + name);

        foreach (FieldInfo field in typeof(ChoiceFixture).GetFields())
        {
            bool data = field.Name == "SelectedObjects" || field.Name == "MenuPath" || field.Name == "Count";
            Require(FactoryStateCodecSelection.IsData(field) == data, "Incorrect container/choice selection: " + field.Name);
        }
        foreach (Type type in new Type[] { typeof(Sims3.Gameplay.Interactions.Stage), typeof(Sims3.Gameplay.Interactions.SimpleStage),
            typeof(Sims3.Gameplay.Interactions.TimedStage), typeof(Sims3.SimIFace.Route), typeof(Sims3.SimIFace.StateMachineClient),
            typeof(Sims3.Gameplay.EventSystem.EventListener), typeof(Sims3.Gameplay.Socializing.Conversation),
            typeof(Sims3.Gameplay.Autonomy.ReactionBroadcaster), typeof(Sims3.Gameplay.Core.DynamicRegionBase),
            typeof(Sims3.Gameplay.Utilities.AlarmHandle), typeof(Sims3.Gameplay.Utilities.AlarmManager),
            typeof(Sims3.Gameplay.Actors.Sim.SwitchOutfitHelper), typeof(Sims3.SimIFace.ObjectSound) })
            Require(FactoryStateCodecSelection.IsFactory(type), "Runtime resource must remain owned by factory: " + type.FullName);

        // Use the real EA classes without a running simulator. A factory-created
        // alias/stage is represented by an identity marker before applying data.
        object fishCopy = FormatterServices.GetUninitializedObject(fish);
        object localStage = FormatterServices.GetUninitializedObject(typeof(Sims3.Gameplay.Interactions.IndefiniteStage));
        Field(fish, "mIndefiniteStage").SetValue(fishCopy, localStage);
        FactoryStateCodecSelection.ApplyDefaults(fishCopy, fishData);
        Require(Object.ReferenceEquals(Field(fish, "mIndefiniteStage").GetValue(fishCopy), localStage), "Applying FishHere data replaced the local stage/callback owner");

        object attendCopy = FormatterServices.GetUninitializedObject(attend);
        object localDefinition = FormatterServices.GetUninitializedObject(definition);
        Field(attend, "InteractionObjectPair").SetValue(attendCopy, new Sims3.Gameplay.Autonomy.InteractionObjectPair(
            (Sims3.Gameplay.Interactions.InteractionDefinition)localDefinition, null));
        Field(attend, "mDef").SetValue(attendCopy, localDefinition);
        FactoryStateCodecSelection.ValidateAliases((Sims3.Gameplay.Interactions.InteractionInstance)attendCopy);
        FactoryStateCodecSelection.ApplyDefaults(attendCopy, attendData);
        Require(Object.ReferenceEquals(Field(attend, "mDef").GetValue(attendCopy), localDefinition), "Applying AttendClass data replaced the local definition alias");
        FactoryStateCodecSelection.ValidateAliases((Sims3.Gameplay.Interactions.InteractionInstance)attendCopy);
        Field(attend, "mDef").SetValue(attendCopy, FormatterServices.GetUninitializedObject(definition));
        bool rejected = false;
        try { FactoryStateCodecSelection.ValidateAliases((Sims3.Gameplay.Interactions.InteractionInstance)attendCopy); }
        catch (InvalidOperationException) { rejected = true; }
        Require(rejected, "A distinct definition choice must reject instead of being silently omitted");
    }
}
