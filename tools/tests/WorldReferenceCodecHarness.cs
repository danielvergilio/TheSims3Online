using System;
using System.IO;
using System.Reflection;
using System.Runtime.Serialization;
using Sims3.Gameplay.Core;
using Sims3.Gameplay.Controllers;
using Sims3.Gameplay.Interfaces;
using Sims3.Gameplay.Objects.Electronics;
using Sims3.SimIFace;

internal static class WorldReferenceCodecHarness
{
    private static string sReferences;
    private static int sAssertions;
    private static void Require(bool condition, string message)
    { ++sAssertions; if (!condition) throw new Exception(message); }

    public static int Main(string[] args)
    {
        try
        {
            sReferences = args[0];
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs request)
            {
                string file = Path.Combine(sReferences, new AssemblyName(request.Name).Name + ".dll");
                return File.Exists(file) ? Assembly.LoadFrom(file) : null;
            };
            Run();
            Console.WriteLine("world reference codec: " + sAssertions + " assertions passed against extracted EA types"); return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }

    private static Lot FreshLot(ulong id)
    {
        Lot lot = (Lot)FormatterServices.GetUninitializedObject(typeof(Lot));
        GC.SuppressFinalize(lot);
        typeof(Lot).GetField("mLotId", BindingFlags.Instance | BindingFlags.NonPublic).SetValue(lot, id);
        return lot;
    }

    private static void MustReject(object reference, string world, IGameObject candidate, string message)
    {
        bool rejected = false;
        try { WorldReferenceCodecSelection.Validate(reference, world, candidate); }
        catch (InvalidOperationException) { rejected = true; }
        Require(rejected, message);
    }

    private static void Run()
    {
        WorldReferenceCodecSelection.SelfTest();
        Require(typeof(VisitCommunityLot).BaseType.GetGenericArguments()[1] == typeof(Lot), "Regression 5046 targets a Lot, not a generic native object");
        string world = WorldReferenceCodecSelection.WorldKey((WorldName)1, "C:\\host\\Sunset Valley.world");
        Require(world == WorldReferenceCodecSelection.WorldKey((WorldName)1, "D:/guest/SUNSET VALLEY.world"), "Installation path/case must not change world identity");
        Require(world != WorldReferenceCodecSelection.WorldKey((WorldName)2, "D:/guest/Sunset Valley.world"), "World enum is part of the identity");
        Require(world != WorldReferenceCodecSelection.WorldKey((WorldName)1, "D:/guest/Other.world"), "World filename is part of the identity");

        Lot sender = FreshLot(650770286308919392UL), receiver = FreshLot(sender.LotId);
        object reference = WorldReferenceCodecSelection.Capture(sender, world);
        string encoded = WorldReferenceCodecSelection.Encode(reference);
        Require(encoded.StartsWith("3:lot"), "Lots need their semantic tag rather than local ObjectGuid");
        reference = WorldReferenceCodecSelection.Decode(encoded);
        WorldReferenceCodecSelection.Validate(reference, world, receiver);
        Require(!Object.ReferenceEquals(sender, receiver), "Fixture must use different native proxy objects");
        MustReject(reference, world, FreshLot(sender.LotId + 1), "A different persistent lot must not match");
        MustReject(reference, world + ".other", receiver, "A different world must not match");
        MustReject(reference, world, null, "A missing lot must fail explicitly");
        Terrain terrain = (Terrain)FormatterServices.GetUninitializedObject(typeof(Terrain));
        GC.SuppressFinalize(terrain);
        MustReject(reference, world, terrain, "A different target type must not match a lot identity");
        object terrainReference = WorldReferenceCodecSelection.Capture(terrain, world);
        string terrainEncoded = WorldReferenceCodecSelection.Encode(terrainReference);
        Require(terrainEncoded.StartsWith("7:terrain"), "Terrain requires the world singleton tag");
        WorldReferenceCodecSelection.Validate(WorldReferenceCodecSelection.Decode(terrainEncoded), world, terrain);
        MustReject(terrainReference, world, receiver, "A lot must not match Terrain");

        Type worldLotType = typeof(Lot).Assembly.GetType("Sims3.Gameplay.Core.WorldLot", true);
        Lot worldLot = (Lot)FormatterServices.GetUninitializedObject(worldLotType);
        GC.SuppressFinalize(worldLot);
        object worldLotReference = WorldReferenceCodecSelection.Capture(worldLot, world);
        Require(WorldReferenceCodecSelection.Encode(worldLotReference).StartsWith("8:worldlot"), "World lot requires explicit world-lot lookup");
        WorldReferenceCodecSelection.Validate(worldLotReference, world, worldLot);

        bool rejected = false;
        try { WorldReferenceCodecSelection.Capture(FreshLot(0), world); }
        catch (InvalidOperationException) { rejected = true; }
        Require(rejected, "A regular lot without persistent ID must not be encoded");
        rejected = false;
        try { WorldReferenceCodecSelection.WorldKey((WorldName)1, ""); }
        catch (InvalidOperationException) { rejected = true; }
        Require(rejected, "An unavailable world identity must not be encoded");

        IPhoneCell first = (IPhoneCell)FormatterServices.GetUninitializedObject(typeof(PhoneCell));
        IPhoneCell second = (IPhoneCell)FormatterServices.GetUninitializedObject(typeof(PhoneCell));
        IPhoneCell differentType = (IPhoneCell)FormatterServices.GetUninitializedObject(typeof(PhoneSmart));
        GC.SuppressFinalize(first); GC.SuppressFinalize(second); GC.SuppressFinalize(differentType);
        string phoneType = WorldReferenceCodecSelection.TypeId(typeof(PhoneCell));
        Require(WorldReferenceCodecSelection.MatchPhone(null, first, phoneType, true) == first, "A unique owned phone with exact type must match");
        Require(WorldReferenceCodecSelection.MatchPhone(null, first, phoneType, false) == null, "Another owner's phone must never match");
        Require(WorldReferenceCodecSelection.MatchPhone(null, differentType, phoneType, true) == null, "A phone of a different concrete type must never match");
        Require(WorldReferenceCodecSelection.MatchPhone(first, first, phoneType, true) == first, "Repeated reference to the same phone must preserve identity");
        rejected = false;
        try { WorldReferenceCodecSelection.MatchPhone(first, second, phoneType, true); }
        catch (InvalidOperationException) { rejected = true; }
        Require(rejected, "Two owned phones of the same type must fail instead of selecting an arbitrary one");
    }
}
