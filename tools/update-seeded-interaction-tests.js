const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'tools/tests/InteractionDecisionHarness.cs');
const backup = path.join(root, 'artifacts/InteractionDecisionHarness-before-seeded.cs');
let source = fs.readFileSync(file, 'utf8');
if (!fs.existsSync(backup)) fs.writeFileSync(backup, source, 'utf8');
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error('Missing/ambiguous: ' + before.slice(0, 80));
  source = source.replace(before, after);
}
function range(start, end, after) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error('Missing range ' + start);
  source = source.slice(0, a) + after + source.slice(b);
}
replace('public static void Sleep(uint value) { ++Sleeps; if(Yield!=null) Yield(); }', 'public static void Sleep(uint value) { ++Sleeps; throw new NotSupportedException("Attempting to yield in a non-yielding context!"); }');
replace('        private static string sPlayerSessionDirectory="session";', '        private static string sPlayerSessionDirectory="session";\n        private static string sPlayerSessionName="fixture-session";');
replace('        private static Action<string> OnPayloadRead;', '        private static bool ForbidPayloadIo;\n        private static int PayloadReads,PayloadWrites;');
replace('        private static void WriteInteractionPayloadFile(string path,string value) { Files[path]=value; }', '        private static void WriteInteractionPayloadFile(string path,string value) { if(ForbidPayloadIo)throw new Exception("IO forbidden inside RNG hook");++PayloadWrites;Files[path]=value; }');
range('        private static string ReadInteractionPayloadFile(string path)\n', '        private static string WireTypeId(', '        private static string ReadInteractionPayloadFile(string path) { if(ForbidPayloadIo)throw new Exception("IO forbidden inside RNG hook");++PayloadReads;return Files[path]; }\n');
replace('if(!preserveFiles)Files.Clear();OnPayloadRead=null;', 'if(!preserveFiles)Files.Clear();ForbidPayloadIo=false;PayloadReads=PayloadWrites=0;sPlayerSessionName="fixture-session";');
range('        private static List<ulong[]> Produce(out ulong streamHash)', '        private static MethodInfo RoutingFixtureMethod(', '');
source = source.replaceAll('sDecisionOutgoing.Count==0', 'sDecisionStreams.Count==0');
replace('Require(gameplay(sample)==.314&&sDecisionOutgoing.Count==1&&sDecisionOutgoing.Peek().Stream.Descriptor.Contains("GameplayOutcome"),"normal gameplay outcome still uses an authoritative action stream");', `int nativeBefore=native.Calls;double gameplayValue=gameplay(sample);
            Require(DecisionDoubleValid(gameplayValue)&&sDecisionStreams.Count==1&&native.Calls==nativeBefore,"normal gameplay outcome uses a seeded action stream without consuming the original provider");`);
range('        private static void TestDecisionMetadataYieldRace()\n', '        public static void RunTests()', `        private static ulong[] SeededSequence(string session,int slot,int actorSlot,ulong command,string site,bool secondMember,int count)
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
`);
replace('            TestDecisionMetadataYieldRace();', '            TestSeededSynchronousStreams();');
range('            ulong streamHash;List<ulong[]> packets=Produce(out streamHash);', '            Reset(false);Sims3.Gameplay.Objects.Electronics.Phone.CallChat phone=', '');
fs.writeFileSync(file, source, 'utf8');
console.log('Updated harness to synchronous seeded model; previous tests preserved at ' + backup);
