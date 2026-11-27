using System;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using System.Reflection.Emit;
using System.Text;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.EventSystem;
using Sims3.Gameplay.Interactions;
using Sims3.SimIFace;

namespace Sims3.SimIFace
{
    public struct ObjectGuid
    {
        public ulong Value;
        public static readonly ObjectGuid InvalidObjectGuid = new ObjectGuid();
        public ObjectGuid(ulong value) { Value = value; }
        public static bool operator ==(ObjectGuid left,ObjectGuid right) { return left.Value==right.Value; }
        public static bool operator !=(ObjectGuid left,ObjectGuid right) { return left.Value!=right.Value; }
        public override bool Equals(object other) { return other is ObjectGuid && this==(ObjectGuid)other; }
        public override int GetHashCode() { return Value.GetHashCode(); }
    }
    public interface IRandom { double NextDouble(); }
    public static class RandomGen
    {
        private static IRandom gRandomGen;
        public static double NextDouble() { return gRandomGen.NextDouble(); }
        public static void Install(IRandom value) { gRandomGen=value; }
        public static IRandom Current { get { return gRandomGen; } }
    }
    public static class Simulator
    {
        public static ObjectGuid CurrentTask;
        public static Action Yield;
        public static int Sleeps;
        public static void Sleep(uint value) { ++Sleeps; throw new NotSupportedException("Attempting to yield in a non-yielding context!"); }
    }
}
namespace Sims3.Gameplay.Interfaces { public interface IGameObject { ObjectGuid ObjectId { get; } } }
namespace Sims3.Gameplay.CAS { public sealed class SimDescription { public ulong SimDescriptionId; public Sim CreatedSim; public bool IsVampire; } }
namespace Sims3.Gameplay.Actors
{
    public class Sim : Sims3.Gameplay.Interfaces.IGameObject
    {
        public ObjectGuid ObjectId { get; set; }
        public SimDescription SimDescription;
        public bool IsSelectable;
        public InteractionInstance CurrentInteraction;
        public readonly List<InteractionInstance> Queue = new List<InteractionInstance>();
    }
}
namespace Sims3.Gameplay.Interactions
{
    public class InteractionDefinition { public virtual InteractionDefinition Clone() { return (InteractionDefinition)MemberwiseClone(); } }
    public class InteractionInstance
    {
        public ulong Id,GroupId;
        public Sim InstanceActor;
        public bool Cancelled;
        public bool Autonomous;
        public InteractionDefinition InteractionDefinition = new InteractionDefinition();
    }
}
namespace Sims3.Gameplay.Objects.Electronics
{
    public class Phone
    {
        public sealed class CallChat : InteractionInstance
        {
            public sealed class Definition : InteractionDefinition { public object Receiver; }
            private object mSimToCall;
            private SimDescription mDescription;
            public CallChat() { InteractionDefinition=new Definition(); }
            public void Pick(SimDescription value) { mSimToCall=value; mDescription=value; }
        }
    }
}
namespace Sims3.Gameplay.Objects.Island
{
    public static class BeachTowel
    {
        public static float kChanceNPCPutUpUmbrella=30f,kChanceNPCTurningOnRadio=50f;
    }
    public sealed class BeachTowelPosture
    {
        public sealed class EnterBeachTowel : InteractionInstance { }
    }
}
namespace Sims3.Gameplay.EventSystem
{
    public enum EventTypeId { kEventNone=0, One=1, Alias=1, Two=2 }
    public enum ListenerAction { Keep,Remove }
    public delegate ListenerAction ProcessEventDelegate(Event value);
    public class Event
    {
        public EventTypeId Id;
        public object Actor;
        public Sims3.Gameplay.Interfaces.IGameObject TargetObject;
    }
    public sealed class ScalarEvent : Event { public int Outcome; public string Label; public object Opaque; }
    public sealed class EventListener { public ProcessEventDelegate Handler; }
    public static class EventTracker
    {
        public static readonly List<EventListener> Listeners = new List<EventListener>();
        public static int SideEffects;
        public static EventListener AddListener(EventTypeId kind,ProcessEventDelegate handler)
        { EventListener listener=new EventListener { Handler=handler }; Listeners.Add(listener); return listener; }
        public static void RemoveListener(EventListener listener) { Listeners.Remove(listener); }
    }
}
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const ulong PlayerNetworkBase=0x5453335000000000UL;
        private static bool PlayerModeEnabled=true,MultiplayerSessionFailed,sNetworkWorldReady=true;
        private static bool PlayerNetworkTransportEnabled;
        private static ulong OwnPlayerIncarnation=1;
        private static readonly Dictionary<int,ulong> Incarnations=new Dictionary<int,ulong>();
        private static ulong PlayerIncarnation(int slot) { ulong value;return Incarnations.TryGetValue(slot,out value)?value:1; }
        private static ulong NextEpochSequence(ref ulong sequence)
        {
            if(PlayerNetworkTransportEnabled)
            {
                if((sequence>>32)!=OwnPlayerIncarnation)sequence=OwnPlayerIncarnation<<32;
                if((uint)sequence==UInt32.MaxValue)throw new InvalidOperationException("connection revision counter exhausted");
            }
            if(sequence==UInt64.MaxValue)throw new InvalidOperationException("revision counter exhausted");
            return ++sequence;
        }
        private static int sPlayerSlot=1;
        private static string sPlayerSessionDirectory="session";
        private static string sPlayerSessionName="fixture-session";
        private static readonly object sPublishLock=new object();
        private static readonly Dictionary<int,SimDescription> sPlayerSims=new Dictionary<int,SimDescription>();
        private static readonly Dictionary<ulong,bool> sWireTransmitted=new Dictionary<ulong,bool>();
        private sealed class WireAction { public ulong Sim,Id; public uint Terminal; public bool Released; }
        private static readonly Dictionary<string,WireAction> Actions=new Dictionary<string,WireAction>();
        private static readonly Dictionary<InteractionInstance,WireAction> Members=new Dictionary<InteractionInstance,WireAction>();
        private static readonly Dictionary<string,string> Files=new Dictionary<string,string>();
        private static bool ForbidPayloadIo;
        private static int PayloadReads,PayloadWrites;
        private static readonly List<ulong[]> Sent=new List<ulong[]>();
        private static readonly List<string> Logs=new List<string>();
        private static readonly Dictionary<string,InteractionDefinition> Definitions=new Dictionary<string,InteractionDefinition>();
        private static bool CanSend=true;
        private static int Assertions;
        private static void Require(bool value,string reason) { ++Assertions; if(!value) throw new Exception(reason); }
        private static void Log(string value) { Logs.Add(value); }
        private static void FailMultiplayerSession(string code,string value) { MultiplayerSessionFailed=true; Logs.Add(code+":"+value); }
        private static void InstallInteractionExecutionGate() { }
        private static void RemoveInteractionExecutionGate() { }
        private static ulong NetworkSimId(SimDescription value) { return value.SimDescriptionId; }
        private static bool IsLocalPlayerSim(SimDescription value) { return value.SimDescriptionId==PlayerNetworkBase+(ulong)sPlayerSlot; }
        private static SimDescription FindNetworkSim(ulong id)
        { foreach(SimDescription value in sPlayerSims.Values) if(value.SimDescriptionId==id) return value; return null; }
        private static WireAction FindWireAction(ulong sim,ulong id) { WireAction value; return Actions.TryGetValue(sim+":"+id,out value)?value:null; }
        private static WireAction MatchWireMember(Sim sim,InteractionInstance value) { WireAction action; return Members.TryGetValue(value,out action)?action:null; }
        private static bool IsWireActionStopped(ulong sim,ulong id) { WireAction action=FindWireAction(sim,id); return action!=null && action.Terminal>=3; }
        private static void RegisterWireMember(InteractionInstance value,ulong sim,ulong id)
        {
            WireAction action=FindWireAction(sim,id);
            if(action==null) { action=new WireAction {Sim=sim,Id=id}; Actions.Add(sim+":"+id,action); }
            Members[value]=action; RegisterInteractionDecisionMember(value,sim,id);
        }
        private static void AttachWireCallbacks(InteractionInstance value,ulong sim,ulong id) { RegisterWireMember(value,sim,id); }
        private static List<InteractionInstance> SnapshotWireQueue(Sim sim)
        { List<InteractionInstance> result=new List<InteractionInstance>(sim.Queue); if(sim.CurrentInteraction!=null&&!result.Contains(sim.CurrentInteraction)) result.Add(sim.CurrentInteraction); return result; }
        private static bool CanPublishCount(uint count) { return CanSend; }
        private static bool PublishSharedLocked(uint kind,ulong sim,ulong actor,ulong value) { Sent.Add(new ulong[]{kind,sim,actor,value}); return true; }
        private static bool PublishShared(uint kind,ulong sim,ulong actor,ulong value) { return CanSend&&PublishSharedLocked(kind,sim,actor,value); }
        private static bool NativeCreateDirectory(string path) { return true; }
        private static void WriteInteractionPayloadFile(string path,string value) { if(ForbidPayloadIo)throw new Exception("IO forbidden inside RNG hook");++PayloadWrites;Files[path]=value; }
        private static string ReadInteractionPayloadFile(string path) { if(ForbidPayloadIo)throw new Exception("IO forbidden inside RNG hook");++PayloadReads;return Files[path]; }
        private static string WireTypeId(Type type) { return type.FullName; }
        private static ulong WireHash(string value) { ulong hash=14695981039346656037UL; foreach(char c in value) { hash^=c;hash=unchecked(hash*1099511628211UL); } return hash; }
        private static T WireExpect<T>(object value) { return (T)value; }
        private sealed class WireWriter
        {
            public readonly StringBuilder Text=new StringBuilder();
            public void Token(string value) { Text.Append(value.Length);Text.Append(':');Text.Append(value); }
            public void Count(int value) { Token(value.ToString(CultureInfo.InvariantCulture)); }
        }
        private sealed class WireReader
        {
            private readonly string mText; private int mAt;
            public WireReader(string value) { mText=value; }
            public string Token() { int end=mText.IndexOf(':',mAt);int length=Int32.Parse(mText.Substring(mAt,end-mAt),CultureInfo.InvariantCulture);mAt=end+1;string result=mText.Substring(mAt,length);mAt+=length;return result; }
            public int Count(int max) { int value=Int32.Parse(Token(),CultureInfo.InvariantCulture);if(value<0||value>max)throw new Exception("count");return value; }
            public void End() { if(mAt!=mText.Length)throw new Exception("trailing"); }
        }
        private static void WireWriteValue(WireWriter writer,object value,int depth) { writer.Token(value==null?String.Empty:Convert.ToString(value,CultureInfo.InvariantCulture)); }
        private static object WireReadValue(WireReader reader,int depth) { return reader.Token(); }
        private static string WireDefinitionFingerprint(InteractionDefinition value)
        { string key=Definitions.Count.ToString(CultureInfo.InvariantCulture);Definitions[key]=value;return key; }
        private static InteractionDefinition WireRestoreDefinition(string type,string fingerprint) { return Definitions[fingerprint].Clone(); }
        private sealed class FixedRandom : IRandom
        {
            public double Value; public int Calls;
            public FixedRandom(double value) { Value=value; }
            public double NextDouble() { ++Calls;return Value; }
        }
        private static void Reset(bool preserveFiles)
        {
            StopInteractionTrace();StopInteractionDecisionSync();
            AppDomain.CurrentDomain.SetData("TS3MP.InteractionExecutionHook.v2", true);
            PlayerModeEnabled=true;MultiplayerSessionFailed=false;sNetworkWorldReady=true;sPlayerSlot=1;
            PlayerNetworkTransportEnabled=false;OwnPlayerIncarnation=1;Incarnations.Clear();
            sPlayerSims.Clear();Actions.Clear();Members.Clear();Sent.Clear();sWireTransmitted.Clear();Logs.Clear();Definitions.Clear();CanSend=true;
            if(!preserveFiles)Files.Clear();ForbidPayloadIo=false;PayloadReads=PayloadWrites=0;sPlayerSessionName="fixture-session";Simulator.CurrentTask=ObjectGuid.InvalidObjectGuid;Simulator.Yield=null;Simulator.Sleeps=0;
        }
        private static Sim Player(int slot,ulong nativeId)
        {
            Sim sim=new Sim { ObjectId=new ObjectGuid(nativeId) };
            sim.SimDescription=new SimDescription {SimDescriptionId=PlayerNetworkBase+(ulong)slot,CreatedSim=sim};sPlayerSims[slot]=sim.SimDescription;return sim;
        }
        private static InteractionInstance Action(Sim sim,ulong id,ulong root)
        { InteractionInstance item=new InteractionInstance {Id=id,GroupId=id,InstanceActor=sim};sim.CurrentInteraction=item;sim.Queue.Add(item);RegisterWireMember(item,PlayerNetworkBase+1,root);return item; }
        private static void ReceiveAll(List<ulong[]> packets)
        { foreach(ulong[] packet in packets)ReceiveInteractionDecisionFrame((uint)packet[0],packet[1],packet[2],packet[3]); }
        private static unsafe ulong Bits(double value) { return *(ulong*)&value; }
        private static MethodInfo RoutingFixtureMethod(ModuleBuilder module,string name,Type parent,string method,MethodInfo target)
        {
            TypeBuilder type=module.DefineType(name,TypeAttributes.Public,parent);
            MethodBuilder member=type.DefineMethod(method,MethodAttributes.Public|MethodAttributes.Static,typeof(double),new Type[]{typeof(Func<double>)});
            member.SetImplementationFlags(MethodImplAttributes.NoInlining|MethodImplAttributes.NoOptimization);
            ILGenerator body=member.GetILGenerator();LocalBuilder result=body.DeclareLocal(typeof(double));
            body.Emit(OpCodes.Ldarg_0);
            if(target==null)body.Emit(OpCodes.Callvirt,typeof(Func<double>).GetMethod("Invoke"));else body.Emit(OpCodes.Call,target);
            body.Emit(OpCodes.Stloc,result);body.Emit(OpCodes.Ldloc,result);body.Emit(OpCodes.Ret);
            return type.CreateType().GetMethod(method);
        }

        private static Func<Func<double>,double> RoutingFixtureLoop(ModuleBuilder module,string name,MethodInfo target)
        {
            MethodInfo method=RoutingFixtureMethod(module,"Sims3.Gameplay.Tests."+name,typeof(Sim),"DoInteraction",target);
            return (Func<Func<double>,double>)Delegate.CreateDelegate(typeof(Func<Func<double>,double>),method);
        }

        private static void TestRoutingRandomPartition()
        {
            // A separate assembly produces actual EA-shaped stack frames. The
            // helper is an InteractionInstance: stopping at that first frame
            // would miss the routing component below it (the runtime regression).
            AssemblyBuilder assembly=AppDomain.CurrentDomain.DefineDynamicAssembly(new AssemblyName("Sims3GameplaySystems"),AssemblyBuilderAccess.Run);
            ModuleBuilder module=assembly.DefineDynamicModule("RoutingFixture");
            MethodInfo helper=RoutingFixtureMethod(module,"Sims3.Gameplay.Tests.GameplayOutcome",typeof(InteractionInstance),"ComputeOutcome",null);
            MethodInfo routing=RoutingFixtureMethod(module,"Sims3.Gameplay.Actors.SimRoutingComponent",typeof(object),"CheckAndUpdateRouteForStations",helper);
            MethodInfo inherited=RoutingFixtureMethod(module,"Sims3.Gameplay.Objects.Vehicles.FixtureRoutingComponent",routing.DeclaringType,"Plan",helper);
            MethodInfo planner=RoutingFixtureMethod(module,"Sims3.Gameplay.Routing.FixturePlanner",typeof(object),"Plan",helper);
            MethodInfo simWrapper=RoutingFixtureMethod(module,"Sims3.Gameplay.Tests.RouteWrapperSim",typeof(Sim),"RouteToPoint",helper);
            MethodInfo route=RoutingFixtureMethod(module,"Sims3.SimIFace.Route",typeof(object),"PlanToPoint",helper);
            TypeBuilder idleBuilder=module.DefineType("Sims3.Gameplay.ActorSystems.IdleManager",TypeAttributes.Public);
            foreach(string name in new string[]{"ChoosePostureIdle","ChooseIdleFromType"})
            {
                MethodBuilder method=idleBuilder.DefineMethod(name,MethodAttributes.Public|MethodAttributes.Static,typeof(double),new Type[]{typeof(Func<double>)});
                method.SetImplementationFlags(MethodImplAttributes.NoInlining|MethodImplAttributes.NoOptimization);
                ILGenerator body=method.GetILGenerator();body.Emit(OpCodes.Ldarg_0);body.Emit(OpCodes.Call,helper);body.Emit(OpCodes.Ret);
            }
            Type idle=idleBuilder.CreateType();
            Func<Func<double>,double> postureIdle=RoutingFixtureLoop(module,"PostureIdleActorLoop",idle.GetMethod("ChoosePostureIdle"));
            Func<Func<double>,double> idleType=RoutingFixtureLoop(module,"IdleTypeActorLoop",idle.GetMethod("ChooseIdleFromType"));
            Func<Func<double>,double> gameplay=RoutingFixtureLoop(module,"GameplayActorLoop",helper);
            Func<Func<double>,double>[] localRoutes=new Func<Func<double>,double>[] {
                RoutingFixtureLoop(module,"RoutingActorLoop",routing),RoutingFixtureLoop(module,"InheritedActorLoop",inherited),
                RoutingFixtureLoop(module,"PlannerActorLoop",planner),RoutingFixtureLoop(module,"WrapperActorLoop",simWrapper),RoutingFixtureLoop(module,"NativeRouteActorLoop",route)};
            Reset(false);FixedRandom native=new FixedRandom(.314);RandomGen.Install(native);StartInteractionDecisionSync();
            Sim actor=Player(1,101);Action(actor,77,77);Simulator.CurrentTask=actor.ObjectId;
            Func<double> sample=sInteractionRandomProvider.NextDouble;
            foreach(Func<Func<double>,double> localRoute in localRoutes)
                Require(localRoute(sample)==.314&&sDecisionStreams.Count==0,"local route planning must never create an authoritative gameplay stream, including mixed Interaction helper stacks");
            Require(native.Calls==5&&!MultiplayerSessionFailed,"local planning calls the original provider without replication waits or failure");
            Require(postureIdle(sample)==.314&&idleType(sample)==.314&&sDecisionStreams.Count==0,"the two proved idle animation selectors stay local even above an Interaction helper");
            Require(IsLocalIdleDecisionFrame(idle,"ChoosePostureIdle")&&!IsLocalIdleDecisionFrame(idle,"OtherGameplayMethod")&&!IsLocalIdleDecisionFrame(helper.DeclaringType,"ChoosePostureIdle"),"idle partition requires both exact EA type and one of the two proved presentation methods");
            int nativeBefore=native.Calls;double gameplayValue=gameplay(sample);
            Require(DecisionDoubleValid(gameplayValue)&&sDecisionStreams.Count==1&&native.Calls==nativeBefore,"normal gameplay outcome uses a seeded action stream without consuming the original provider");
            Require(IsLocalRoutingDecisionFrame(routing.DeclaringType,"CheckAndUpdateRouteForStations")&&!IsLocalRoutingDecisionFrame(helper.DeclaringType,"ComputeOutcome"),"routing is an explicit infrastructure partition, not a blanket interaction/name exclusion");
            Reset(false);sPlayerSlot=2;native=new FixedRandom(.707);RandomGen.Install(native);StartInteractionDecisionSync();
            actor=Player(1,202);Action(actor,900,77);Simulator.CurrentTask=actor.ObjectId;sample=sInteractionRandomProvider.NextDouble;
            Require(localRoutes[0](sample)==.707&&native.Calls==1&&Simulator.Sleeps==0&&!MultiplayerSessionFailed&&sDecisionStreams.Count==0,"replica route graph may draw without any owner routing stream and must not time out");
            Require(postureIdle(sample)==.707&&idleType(sample)==.707&&Simulator.Sleeps==0&&!MultiplayerSessionFailed&&sDecisionStreams.Count==0,"replica idle loop cadence draws locally without requiring matching owner animation streams");
        }

        private static bool TowelUmbrellaModel(Sim actor,InteractionInstance item,Func<double> random)
        {
            // Exact branching order from EA IL1538341..1538368. In particular
            // vampire=true occurs before selectable and never asks for a draw.
            if(actor.SimDescription.IsVampire)return true;
            if(actor.IsSelectable&&!item.Autonomous)return false;
            return (float)random()*100f<Sims3.Gameplay.Objects.Island.BeachTowel.kChanceNPCPutUpUmbrella;
        }

        private static void TestSelectableBeachBranches()
        {
            Reset(false);Sim actor=Player(1,101),sideB=Player(2,202);
            var item=new Sims3.Gameplay.Objects.Island.BeachTowelPosture.EnterBeachTowel {Id=77,InstanceActor=actor};
            string prefix=WireTypeId(item.GetType())+"|Boolean ",umbrella=prefix+"ShouldPutUpUmbrella()|IL=0",stereo=prefix+"ShouldTurnOnStereo()|IL=0";
            double value;
            actor.IsSelectable=true;
            Require(!TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value),"owner manual branch never fabricates an authoritative random draw");
            Require(!TowelUmbrellaModel(actor,item,delegate{throw new Exception("owner manual branch must not draw");}),"EA selectable manual branch is false without RNG");
            sPlayerSlot=2;actor.IsSelectable=false;
            Require(TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value)&&DecisionDoubleValid(value)&&(float)value*100f==100f,"replica NPC branch encodes exactly false using a valid IRandom double");
            double adapted=value;
            Require(!TowelUmbrellaModel(actor,item,delegate{return adapted;})&&sDecisionStreams.Count==0&&sDecisionStreams.Count==0,"normalizing selectable outcome creates no nonexistent stream or owner draw");
            Require(TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,stereo,out value),"only the second proved BeachTowel stereo method is also adapted");
            Require(!TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,prefix+"OtherGameplayChoice()|IL=0",out value),"other gameplay decisions retain authoritative RNG");
            Require(!TryAdaptReplicaSelectableBranch(sideB,item,PlayerNetworkBase+1,77,umbrella,out value),"side B actor in another player's root cannot use owner-manual semantics");
            item.Autonomous=true;Require(!TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value),"autonomous actions keep their real RNG decisions");item.Autonomous=false;
            actor.IsSelectable=true;Require(!TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value),"a selectable replay does not enter the NPC adapter");actor.IsSelectable=false;
            Require(!TryAdaptReplicaSelectableBranch(actor,new InteractionInstance(),PlayerNetworkBase+1,77,umbrella,out value),"unrelated posture or interaction is never adapted");
            actor.SimDescription.IsVampire=true;
            Require(TowelUmbrellaModel(actor,item,delegate{throw new Exception("vampire branch must not draw");}),"vampire umbrella branch remains true before RNG and is untouched");actor.SimDescription.IsVampire=false;
            float originalChance=Sims3.Gameplay.Objects.Island.BeachTowel.kChanceNPCPutUpUmbrella;
            Sims3.Gameplay.Objects.Island.BeachTowel.kChanceNPCPutUpUmbrella=100f;
            Require(TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value)&&!TowelUmbrellaModel(actor,item,delegate{return value;}),"100 percent NPC tuning still normalizes to the owner's false manual branch");
            Sims3.Gameplay.Objects.Island.BeachTowel.kChanceNPCPutUpUmbrella=101f;bool invalid=false;
            try{TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value);}catch(InvalidOperationException ex){invalid=ex.Message.Contains("[0,100]");}
            Require(invalid,"out-of-contract tuning fails explicitly rather than guessing a branch");
            Sims3.Gameplay.Objects.Island.BeachTowel.kChanceNPCPutUpUmbrella=originalChance;
            PlayerModeEnabled=false;Require(!TryAdaptReplicaSelectableBranch(actor,item,PlayerNetworkBase+1,77,umbrella,out value),"adapter is scoped to multiplayer only");
            Reset(false);
        }

        private static ulong[] SeededSequence(string session,int slot,int actorSlot,ulong command,string site,bool secondMember,int count)
        {
            Reset(false);sPlayerSessionName=session;sPlayerSlot=slot;
            FixedRandom original=new FixedRandom(slot==1?.125:.99);RandomGen.Install(original);StartInteractionDecisionSync();
            Sim first=Player(1,slot==1?101UL:901UL),second=Player(2,slot==1?202UL:902UL),actor=actorSlot==1?first:second;
            if(secondMember)Action(actor,555,command);
            InteractionInstance item=Action(actor,slot==1?77UL:900UL,command);Simulator.CurrentTask=actor.ObjectId;
            ForbidPayloadIo=true;ulong[] values=new ulong[count];
            for(int index=0;index<count;++index)
            {
                double value=NextScopedInteractionRandom(original,actor,item,PlayerNetworkBase+1,command,site);
                if(!DecisionDoubleValid(value))throw new Exception("seeded double out of range");
                values[index]=Bits(value);
            }
            Require(original.Calls==0&&Simulator.Sleeps==0&&PayloadReads==0&&PayloadWrites==0&&Sent.Count==0,"seeded source/replay core never yields, accesses files, publishes packets or consumes original RNG");
            Require(!HasPendingInteractionDecisions(PlayerNetworkBase+1,command),"synchronous model has no pending network decisions");
            return values;
        }

        private static bool EqualSequence(ulong[] left,ulong[] right)
        { if(left.Length!=right.Length)return false;for(int index=0;index<left.Length;++index)if(left[index]!=right[index])return false;return true; }

        private static void TestSeededSynchronousStreams()
        {
            Require(MixInteractionDecision(0x9e3779b97f4a7c15UL)==0xe220a8397b1dcdafUL,"SplitMix64 agrees with its known first seed-zero vector");
            ulong[] owner=SeededSequence("shared-session",1,1,77,"EA.Branch|IL=12",false,2048);
            ulong[] replica=SeededSequence("shared-session",2,1,77,"EA.Branch|IL=12",false,2048);
            Require(EqualSequence(owner,replica),"owner and replica calculate identical 53-bit doubles despite different local IDs and native RNG providers");
            Require(!EqualSequence(owner,SeededSequence("other-session",2,1,77,"EA.Branch|IL=12",false,2048)),"session identity separates seeded streams");
            Require(!EqualSequence(owner,SeededSequence("shared-session",2,1,78,"EA.Branch|IL=12",false,2048)),"source command identity separates seeded streams");
            Require(!EqualSequence(owner,SeededSequence("shared-session",2,2,77,"EA.Branch|IL=12",false,2048)),"acting Sim identity separates seeded streams");
            Require(!EqualSequence(owner,SeededSequence("shared-session",2,1,77,"EA.OtherBranch|IL=12",false,2048)),"callsite separates seeded streams");
            Require(!EqualSequence(owner,SeededSequence("shared-session",2,1,77,"EA.Branch|IL=12",true,2048)),"member ordinal separates repeated member types");
            Require(EqualSequence(SeededSequence("shared-session",1,2,77,"shared-child",false,256),SeededSequence("shared-session",2,2,77,"shared-child",false,256)),"participant B uses the same root/actor seed even when ownership roles differ");
            Require(EqualSequence(SeededSequence("shared-session",1,1,77,"managed-stack-unavailable|member-sequence",false,256),SeededSequence("shared-session",2,1,77,"managed-stack-unavailable|member-sequence",false,256)),"missing optional IL offset still has a synchronous deterministic sequence");

            // OwnerComplete must not make a replay wait or reset its stream.
            SeededSequence("shared-session",2,1,77,"EA.Branch|IL=12",false,3);
            Sim actor=sPlayerSims[1].CreatedSim;InteractionInstance item=actor.CurrentInteraction;WireAction action=FindWireAction(PlayerNetworkBase+1,77);
            FixedRandom never=new FixedRandom(.8);action.Terminal=2;
            double afterComplete=NextScopedInteractionRandom(never,actor,item,PlayerNetworkBase+1,77,"EA.Branch|IL=12");
            Require(Bits(afterComplete)==owner[3]&&never.Calls==0&&Simulator.Sleeps==0,"owner completion does not block a synchronous replay draw");
            item.Cancelled=true;bool cancelled=false;
            try{NextScopedInteractionRandom(never,actor,item,PlayerNetworkBase+1,77,"EA.Branch|IL=12");}catch(DecisionCancelledException){cancelled=true;}
            Require(cancelled&&!MultiplayerSessionFailed&&never.Calls==0,"normal cancellation remains nonfatal and never falls back to native RNG");

            SeededSequence("shared-session",1,1,77,"collision-test",false,1);
            actor=sPlayerSims[1].CreatedSim;item=actor.CurrentInteraction;DecisionStream stream=GetDecisionStream(sDecisionMembers[item],"collision-test");stream.Descriptor+="|bad";
            bool conflict=false;try{NextScopedInteractionRandom(never,actor,item,PlayerNetworkBase+1,77,"collision-test");}catch(InvalidOperationException){conflict=true;}
            Require(conflict&&MultiplayerSessionFailed&&never.Calls==0,"descriptor/collision errors remain explicit instead of being masked by seeded mode");

            SeededSequence("shared-session",1,1,77,"bounded",false,1);actor=sPlayerSims[1].CreatedSim;item=actor.CurrentInteraction;
            for(int index=1;index<InteractionRandomStreamLimit;++index)NextScopedInteractionRandom(never,actor,item,PlayerNetworkBase+1,77,"bounded-"+index);
            bool bounded=false;try{NextScopedInteractionRandom(never,actor,item,PlayerNetworkBase+1,77,"overflow");}catch(InvalidOperationException){bounded=true;}
            Require(bounded&&MultiplayerSessionFailed&&never.Calls==0,"seeded stream registry is bounded without a native random fallback");
            Reset(false);RandomGen.Install(new FixedRandom(.2));StartInteractionDecisionSync();
            ReceiveInteractionDecisionFrame(InteractionRandomStream,PlayerNetworkBase+1,77,123);
            Require(MultiplayerSessionFailed&&PayloadReads==0&&Logs.Exists(delegate(string line){return line.Contains("RNG_PROTOCOL_MISMATCH");}),"legacy tape packets fail explicit protocol compatibility without IO or changing RNG state");
            Reset(false);sPlayerSessionName="";StartInteractionDecisionSync();Require(MultiplayerSessionFailed&&!sInteractionDecisionsStarted,"missing shared session seed fails explicitly before installing the hook");
            Reset(false);
        }
        public static void RunTests()
        {
            TestRoutingRandomPartition();
            TestSelectableBeachBranches();
            TestSeededSynchronousStreams();
            Reset(false);FixedRandom initial=new FixedRandom(.3);RandomGen.Install(initial);StartInteractionDecisionSync();
            Require(RandomGen.Current is InteractionRandomProvider,"wrapper installs exact IRandom field");
            Require(RandomGen.NextDouble()==.3&&initial.Calls==1&&sDecisionStreams.Count==0,"untracked simulation uses original provider");
            StopInteractionDecisionSync();Require(Object.ReferenceEquals(RandomGen.Current,initial),"stop restores only its original provider");
            StartInteractionDecisionSync();FixedRandom external=new FixedRandom(.7);RandomGen.Install(external);TryInstallInteractionRandomProvider();
            Require(MultiplayerSessionFailed,"foreign provider replacement is explicit compatibility failure");StopInteractionDecisionSync();Require(Object.ReferenceEquals(RandomGen.Current,external),"stop must preserve foreign replacement");

            Reset(false);RandomGen.Install(new FixedRandom(.1));StartInteractionDecisionSync();
            Sim actor=Player(1,101),other=Player(2,202);InteractionInstance root=Action(actor,77,77);
            Simulator.CurrentTask=actor.ObjectId;
            using(SuppressInteractionRandomForCurrentTask())
            {
                Require(sDecisionSuppressedTasks[101]==1,"task scope owns one suppression");
                using(SuppressInteractionRandomForCurrentTask())Require(sDecisionSuppressedTasks[101]==2,"nested suppression balances per task");
                Simulator.CurrentTask=other.ObjectId;Require(!sDecisionSuppressedTasks.ContainsKey(202),"yield/other Sim must not inherit suppression");Simulator.CurrentTask=actor.ObjectId;
            }
            Require(sDecisionSuppressedTasks.Count==0,"all task suppressions released");
            InteractionInstance old=new InteractionInstance {Id=1,InstanceActor=other};other.Queue.Add(old);ObserveInteractionCausalQueue(other);
            InteractionInstance child=new InteractionInstance {Id=2,InstanceActor=other};other.Queue.Add(child);ObserveInteractionCausalQueue(other);
            Require(MatchWireMember(other,child)==FindWireAction(PlayerNetworkBase+1,77)&&MatchWireMember(other,old)==null,"only a newly queued item gains causal task lineage");
            Simulator.CurrentTask=new ObjectGuid(999);InteractionInstance ui=new InteractionInstance {Id=3,InstanceActor=other};other.Queue.Add(ui);ObserveInteractionCausalQueue(other);
            Require(MatchWireMember(other,ui)==null,"unrelated UI/pump task is not a causal source");

            Reset(false);Sims3.Gameplay.Objects.Electronics.Phone.CallChat phone=new Sims3.Gameplay.Objects.Electronics.Phone.CallChat {Id=40};
            Require(ShouldDeferWireCommandCapture(phone),"unresolved phone picker defers command publication");Sim chosen=Player(2,202);phone.Pick(chosen.SimDescription);
            Require(!ShouldDeferWireCommandCapture(phone),"selected phone receiver releases capture gate");
            var originalDef=(Sims3.Gameplay.Objects.Electronics.Phone.CallChat.Definition)phone.InteractionDefinition;
            var wireDef=(Sims3.Gameplay.Objects.Electronics.Phone.CallChat.Definition)ResolveWireDecisionDefinition(phone);
            Require(originalDef.Receiver==null&&Object.ReferenceEquals(wireDef.Receiver,chosen.SimDescription)&&!Object.ReferenceEquals(originalDef,wireDef),"wire-only definition contains decision without mutating menu singleton");

            Reset(false);RandomGen.Install(new FixedRandom(.2));StartInteractionDecisionSync();actor=Player(1,101);root=Action(actor,77,77);Simulator.CurrentTask=actor.ObjectId;
            EventListener foreign=EventTracker.AddListener(EventTypeId.One,delegate(Event value){return ListenerAction.Keep;});StartInteractionTrace();
            Require(sInteractionTraceListeners.Count==2,"engine enum aliases register one listener per actual event ID");
            ScalarEvent observed=new ScalarEvent {Id=EventTypeId.One,Actor=actor,Outcome=7,Label="branch",Opaque=new object()};
            OnInteractionTraceEvent(observed);OnInteractionTraceEvent(observed);
            Require(sInteractionTracePending.Count==1&&sInteractionTracePending[0].Count==2&&sInteractionTracePending[0].RootId==77,"journal preserves root proof and coalesces only adjacent identical events");
            Require(sInteractionTracePending[0].Values.Contains("Outcome")&&!sInteractionTracePending[0].Values.Contains("Opaque"),"journal captures scalar branch data without cloning executable objects");
            PollInteractionTrace();Require(Sent.Count==1&&Sent[0][0]==InteractionEventJournal,"event journal flushes outside callback");ulong[] journal=Sent[0];
            sPlayerSlot=2;ReceiveInteractionEventJournal(journal[1],journal[2],journal[3]);
            Require(!MultiplayerSessionFailed&&EventTracker.SideEffects==0&&Logs.Exists(delegate(string line){return line.Contains("owner event observed");}),"replica observes owner journal without duplicating game side effects");
            OnInteractionTraceEvent(observed);OnInteractionTraceEvent(observed);FindWireAction(PlayerNetworkBase+1,77).Terminal=2;FindWireAction(PlayerNetworkBase+1,77).Released=true;
            PollInteractionTrace();
            Require(!MultiplayerSessionFailed&&Logs.Exists(delegate(string line){return line.Contains("event comparison")&&line.Contains("equal=True");}),"replica locally compares event counts after group release");
            OnInteractionTraceEvent(observed);PollInteractionTrace();
            Require(!MultiplayerSessionFailed&&Logs.Exists(delegate(string line){return line.Contains("event comparison")&&line.Contains("equal=False");})&&EventTracker.SideEffects==0,"selectability-dependent event divergence is diagnostic, without replay or failure");
            for(uint eventId=1;eventId<140;++eventId)TrackInteractionEventComparison(PlayerNetworkBase+1,77,PlayerNetworkBase+1,eventId,1,false);
            Require(sInteractionTraceComparisons.Count==128&&sInteractionTraceComparisonOrder.Count==128,"local/owner event comparisons keep a bounded diagnostic window");
            ReceiveInteractionEventJournal(journal[1],journal[2],journal[3]);Require(!MultiplayerSessionFailed,"event journal replay deduplicates");
            ReceiveInteractionEventJournal(journal[1],journal[2],journal[3]+1);Require(MultiplayerSessionFailed,"changed journal duplicate fails checksum contract");
            StopInteractionTrace();Require(EventTracker.Listeners.Contains(foreign)&&EventTracker.Listeners.Count==1,"stop removes only the mod's engine listeners");EventTracker.RemoveListener(foreign);

            Reset(false);PlayerNetworkTransportEnabled=true;OwnPlayerIncarnation=3;Incarnations[1]=3;actor=Player(1,101);StartInteractionTrace();
            observed=new ScalarEvent {Id=EventTypeId.One,Actor=actor,Outcome=7};OnInteractionTraceEvent(observed);PollInteractionTrace();
            journal=Sent[0];
            Require(journal[2]==((3UL<<32)|1)&&sInteractionTraceSequence==journal[2],"event sequence preserves the full 64-bit connection incarnation");
            OnInteractionTraceEvent(observed);PollInteractionTrace();
            Require(Sent[1][2]==journal[2]+1,"event sequence increments within its current incarnation");
            sPlayerSlot=2;Incarnations[1]=4;ForbidPayloadIo=true;
            ReceiveInteractionEventJournal(journal[1],journal[2],journal[3]);
            Require(!MultiplayerSessionFailed&&PayloadReads==0&&sInteractionTraceReceived.Count==0,"journal from an old incarnation is discarded before payload IO or dedup state mutation");
            ForbidPayloadIo=false;ulong currentSequence=(4UL<<32)|1;
            string currentJournal=CaptureEventJournal(journal[1],currentSequence,new List<InteractionEventRecord>());
            Files[InteractionJournalPath(journal[1],currentSequence)]=currentJournal;
            ReceiveInteractionEventJournal(journal[1],currentSequence,WireHash(currentJournal));
            Require(!MultiplayerSessionFailed&&sInteractionTraceReceived[journal[1]]==currentSequence,"current incarnation journal is accepted after discarding stale traffic");
            Reset(false);
            Console.WriteLine("Interaction decisions: "+Assertions+" assertions passed against production RNG/late-picker/causal-journal modules; no game launched.");
        }
    }
    public static class Program { public static void Main(){Bootstrap.RunTests();} }
}
