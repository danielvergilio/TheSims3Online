using System;
using System.Collections.Generic;
using System.Text;
namespace Sims3.Gameplay.Actors { public sealed class Sim { public object Inventory; } }
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private sealed class InventoryReplicaItem
        { public ulong OriginOwner,Token,ParentOwner,ParentToken,NativeId;public string Type;public uint Stack;public bool Hidden; }
        private sealed class WireWriter
        { public readonly StringBuilder Text=new StringBuilder();public void Token(string value){Text.Append(value.Length).Append(':').Append(value);} }
        private static List<InventoryReplicaItem> CaptureInventoryTree(object inventory){return new List<InventoryReplicaItem>((List<InventoryReplicaItem>)inventory);}
        private static string InventoryIdentityKey(ulong owner,ulong token){return owner+":"+token;}
        private static ulong WireHash(string text){ulong value=14695981039346656037;unchecked{foreach(char c in text){value^=c;value*=1099511628211;}}return value;}
        private static InventoryReplicaItem Item(ulong token,uint stack,ulong native){return new InventoryReplicaItem{OriginOwner=1,Token=token,Stack=stack,NativeId=native,Type="game|Fish"};}
        private static int Checks;
        private static void Check(bool value,string reason){++Checks;if(!value)throw new Exception(reason);}
        public static void Run()
        {
            Sims3.Gameplay.Actors.Sim a=new Sims3.Gameplay.Actors.Sim(),b=new Sims3.Gameplay.Actors.Sim();
            List<InventoryReplicaItem> left=new List<InventoryReplicaItem>{Item(10,7,111),Item(11,7,112)};
            List<InventoryReplicaItem> right=new List<InventoryReplicaItem>{Item(11,900,999),Item(10,900,998)};
            a.Inventory=left;b.Inventory=right;
            ulong initial=LogicalNetworkInventoryDigest(a);
            Check(initial==LogicalNetworkInventoryDigest(b),"different native IDs, stack numbers and enumeration order must compare logically equal");
            right[0].Hidden=true;Check(initial!=LogicalNetworkInventoryDigest(b),"hidden visibility is part of canonical state");right[0].Hidden=false;
            right[0].Stack=901;Check(initial!=LogicalNetworkInventoryDigest(b),"different stack grouping is a divergence");right[0].Stack=900;
            right[0].ParentOwner=2;right[0].ParentToken=99;Check(initial!=LogicalNetworkInventoryDigest(b),"different container identity is a divergence");right[0].ParentOwner=right[0].ParentToken=0;
            right[0].Type="game|Book";Check(initial!=LogicalNetworkInventoryDigest(b),"different concrete item type is a divergence");right[0].Type="game|Fish";
            right[0].OriginOwner=2;Check(initial!=LogicalNetworkInventoryDigest(b),"item origin is preserved across transfers");right[0].OriginOwner=1;
            right.RemoveAt(0);Check(initial!=LogicalNetworkInventoryDigest(b),"missing item is detected");
            Check(LogicalNetworkInventoryDigest(null)==0,"missing actor reports unavailable instead of a native fingerprint");
            Console.WriteLine("Logical inventory digest: "+Checks+" checks passed using production digest; native IDs never determine equivalence.");
        }
    }
}
public static class Program{public static int Main(){try{TS3MultiplayerObservation.Bootstrap.Run();return 0;}catch(Exception error){Console.Error.WriteLine(error);return 1;}}}
