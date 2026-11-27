using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using Sims3.Gameplay.Socializing;
using Sims3.Gameplay.Utilities;
using Sims3.UI.Controller;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const uint PlayerFundsState=0xffffffb2, PlayerRelationshipState=0xffffffb3;
        private static bool sPlayerSessionStateStarted=true, MultiplayerSessionFailed;
        private static bool PlayerNetworkTransportEnabled;
        private static int sPlayerSlot=2;
        private static string sPlayerSessionDirectory="fixture";
        private static FieldInfo[] sPlayerLtrFields,sPlayerRelationshipFields;
        private static readonly Dictionary<ulong,PlayerFundsSnapshot> sPlayerFundsSnapshots=new Dictionary<ulong,PlayerFundsSnapshot>();
        private static readonly Dictionary<string,PlayerRelationshipSnapshot> sPlayerRelationshipSnapshots=new Dictionary<string,PlayerRelationshipSnapshot>();
        private static readonly Dictionary<string,ulong> sPlayerRelationshipReporterSequences=new Dictionary<string,ulong>();
        private static readonly Dictionary<string,string> FixtureFiles=new Dictionary<string,string>();
        private static void FailMultiplayerSession(string code,string message) { MultiplayerSessionFailed=true; }
        private static string ReadInteractionPayloadFile(string path) { return FixtureFiles[path]; }
        private static void SetRaw(object target,string name,object value)
        { target.GetType().GetField(name,BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic).SetValue(target,value); }
        private static object GetRaw(object target,string name)
        { return target.GetType().GetField(name,BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic).GetValue(target); }
        private static void RejectRelationship(string payload,ulong sequence,string message)
        { bool rejected=false;try { DecodePlayerRelationship(payload,sequence); }catch(InvalidOperationException) {rejected=true;}Require(rejected,message); }

        public static void RunPlayerSessionStateTests()
        {
            sPlayerLtrFields=PlayerRelationshipScalarFields(typeof(LongTermRelationship));
            sPlayerRelationshipFields=PlayerRelationshipScalarFields(typeof(Relationship));
            Require(HasField(new List<FieldInfo>(sPlayerLtrFields),"mLiking")&&HasField(new List<FieldInfo>(sPlayerLtrFields),"mCurrentLtr")&&HasField(new List<FieldInfo>(sPlayerLtrFields),"mInteraction"),"LTR schema retains liking/state/interaction history");
            Require(!HasField(new List<FieldInfo>(sPlayerLtrFields),"mParent"),"LTR parent graph never enters snapshot");
            Require(!HasField(new List<FieldInfo>(sPlayerRelationshipFields),"IsPetRel")&&!HasField(new List<FieldInfo>(sPlayerRelationshipFields),"SimDescriptionA"),"readonly/Sim references never enter scalar snapshot");
            Require(HasField(new List<FieldInfo>(sPlayerRelationshipFields),"mWhenAllowedToStayOverSimA"),"directional relationship timestamp retained");
            LongTermRelationship ltr=Fresh<LongTermRelationship>();
            SetRaw(ltr,"mLiking",72.5f);SetRaw(ltr,"mCurrentLtr",LongTermRelationshipTypes.Friend);
            SetRaw(ltr,"mInteraction",(LongTermRelationship.InteractionBits)8193);
            SetRaw(ltr,"mSimAWasBetrayed",new DateAndTime(123));SetRaw(ltr,"mSimBWasBetrayed",new DateAndTime(456));
            Relationship relationship=Fresh<Relationship>();SetRaw(relationship,"mLTR",ltr);
            SetRaw(relationship,"AttractionScore",Single.PositiveInfinity);
            SetRaw(relationship,"mWhenAllowedToStayOverSimA",new DateAndTime(12));SetRaw(relationship,"mWhenAllowedToStayOverSimB",new DateAndTime(34));
            ulong a=PlayerNetworkBase+1,b=PlayerNetworkBase+2;
            string payload=EncodePlayerRelationship(b,a,7,relationship);
            PlayerRelationshipSnapshot snapshot=DecodePlayerRelationship(payload,7);
            Require(snapshot.A==b&&snapshot.B==a&&snapshot.Sequence==7,"payload preserves opposite source A/B orientation");
            int liking=Array.FindIndex(sPlayerLtrFields,delegate(FieldInfo field) {return field.Name=="mLiking";});
            Require((float)snapshot.Ltr[liking]==72.5f,"liking binary roundtrip exact");
            int betrayed=Array.FindIndex(sPlayerLtrFields,delegate(FieldInfo field) {return field.Name=="mSimAWasBetrayed";});
            Require(((DateAndTime)PlayerRelationshipOrientedValue(sPlayerLtrFields,snapshot.Ltr,betrayed,false,"mSimAWasBetrayed","mSimBWasBetrayed")).Ticks==456,"reversed A/B maps betrayal date to same person");
            Require(((DateAndTime)PlayerRelationshipOrientedValue(sPlayerLtrFields,snapshot.Ltr,betrayed,true,"mSimAWasBetrayed","mSimBWasBetrayed")).Ticks==123,"matching orientation retains betrayal date");
            int stay=Array.FindIndex(sPlayerRelationshipFields,delegate(FieldInfo field) {return field.Name=="mWhenAllowedToStayOverSimA";});
            Require(((DateAndTime)PlayerRelationshipOrientedValue(sPlayerRelationshipFields,snapshot.Relationship,stay,false,"mWhenAllowedToStayOverSimA","mWhenAllowedToStayOverSimB")).Ticks==34,"reversed stay-over date maps to same person");
            Require(PlayerRelationshipPairKey(a,b)==PlayerRelationshipPairKey(b,a),"unordered pair uses one authority cache key");
            RejectRelationship(payload,8,"sequence mismatch rejected");
            RejectRelationship(EncodePlayerRelationship(a,a,7,relationship),7,"same Sim relationship rejected");
            RejectRelationship(EncodePlayerRelationship(1,b,7,relationship),7,"nonplayer pair rejected");
            RejectRelationship(payload+"1:x",7,"trailing payload rejected");
            string nanPayload=EncodePlayerRelationship(a,b,7,relationship);
            SetRaw(ltr,"mLiking",Single.NaN);RejectRelationship(EncodePlayerRelationship(a,b,7,relationship),7,"NaN relationship values rejected");
            SetRaw(ltr,"mLiking",72.5f);
            FixtureFiles[PlayerRelationshipPath(7)]=payload;
            ReceivePlayerSessionState(PlayerRelationshipState,a,7,WireHash(payload));
            Require(!MultiplayerSessionFailed&&sPlayerRelationshipSnapshots.Count==1,"host relationship announcement accepted");
            ReceivePlayerSessionState(PlayerRelationshipState,b,7,WireHash(payload));Require(MultiplayerSessionFailed,"guest cannot become relationship authority");
            MultiplayerSessionFailed=false;
            ReceivePlayerSessionState(PlayerFundsState,a,1,500);Require(sPlayerFundsSnapshots[a].Value==500,"owner funds snapshot accepted");
            ReceivePlayerSessionState(PlayerFundsState,a,2,900);ReceivePlayerSessionState(PlayerFundsState,a,1,100);Require(sPlayerFundsSnapshots[a].Value==900,"stale funds revision cannot roll back balance");
            ReceivePlayerSessionState(PlayerFundsState,a,2,900);Require(!MultiplayerSessionFailed,"identical funds retry accepted");
            ReceivePlayerSessionState(PlayerFundsState,a,2,901);Require(MultiplayerSessionFailed,"conflicting funds revision fails closed");
            MultiplayerSessionFailed=false;ReceivePlayerSessionState(PlayerFundsState,a,3,100000000);Require(MultiplayerSessionFailed,"EA balance cap enforced");
            MultiplayerSessionFailed=false;ReceivePlayerSessionState(PlayerFundsState,b,1,500);Require(!sPlayerFundsSnapshots.ContainsKey(b),"local owner does not accept its own balance echo");
            ReceivePlayerSessionState(PlayerFundsState,a,0,1);Require(sPlayerFundsSnapshots[a].Value==900,"zero sequence ignored");
            PlayerNetworkTransportEnabled=true;MultiplayerSessionFailed=false;sPlayerFundsSnapshots.Clear();sPlayerRelationshipSnapshots.Clear();
            ReceivePlayerSessionState(PlayerFundsState,b,1,700);
            Require(!MultiplayerSessionFailed&&sPlayerFundsSnapshots[b].Value==700,"network owner accepts server-committed own funds echo");
            sPlayerFundsSnapshots[b].Applied=true;ReceivePlayerSessionState(PlayerFundsState,b,1,700);
            Require(sPlayerFundsSnapshots[b].Applied,"duplicate canonical funds receipt must not reapply an old balance");
            FixtureFiles[PlayerRelationshipPath(2,7)]=payload;
            ReceivePlayerSessionState(PlayerRelationshipState,b,7,WireHash(payload));
            string pair=PlayerRelationshipPairKey(a,b);
            Require(!MultiplayerSessionFailed&&sPlayerRelationshipSnapshots[pair].Reporter==b,"server can commit slot2 relationship report including to its own source");
            string replacement=EncodePlayerRelationship(a,b,1,relationship);
            FixtureFiles[PlayerRelationshipPath(1,1)]=replacement;
            ReceivePlayerSessionState(PlayerRelationshipState,a,1,WireHash(replacement));
            Require(!MultiplayerSessionFailed&&sPlayerRelationshipSnapshots[pair].Reporter==a&&sPlayerRelationshipSnapshots[pair].Sequence==1,"server-selected reporter can change without comparing unrelated contributor revision numbers");
            ReceivePlayerSessionState(PlayerRelationshipState,b,7,WireHash(payload));
            Require(sPlayerRelationshipSnapshots[pair].Reporter==a,"duplicate older report from previous contributor must not roll back canonical delivery");
            Require(PlayerRelationshipPath(2,8).Contains("relationship-2-8.wire"),"network relationship artifacts are namespaced by submitting slot");
            Console.WriteLine("Player session state: "+Assertions+" checks passed with production schema/receive/codec and real EA types; no game/native calls.");
        }
    }
}

public static class PlayerSessionStateTestProgram
{
    public static int Main(string[] args)
    {
        string references=args[0];
        AppDomain.CurrentDomain.AssemblyResolve+=delegate(object sender,ResolveEventArgs request) {
            string path=Path.Combine(references,new AssemblyName(request.Name).Name+".dll");
            return File.Exists(path)?Assembly.LoadFrom(path):null;
        };
        try { TS3MultiplayerObservation.Bootstrap.RunPlayerSessionStateTests();return 0; }
        catch(Exception error) {Console.Error.WriteLine(error);return 1;}
    }
}
