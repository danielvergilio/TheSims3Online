using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace Sims3.SimIFace
{
    public static class Simulator
    { public static void Sleep(uint ticks) { TS3MultiplayerObservation.Bootstrap.CompleteMailbox(); } }
}

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static unsafe byte* sBufferPtr;
        private static readonly object sPublishLock=new object();
        private static bool MultiplayerSessionFailed,FailFetch;
        private static int sPlayerSlot=1,Checks;
        private static string sPlayerIdentity="player-1",sPlayerSessionName="server-room-123";
        private static string sPlayerSessionDirectory="C:\\cache-a\\server-room-123";
        private static readonly Dictionary<string,string> Local=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        private static readonly Dictionary<string,string> Remote=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        private static readonly List<string> Calls=new List<string>();
        private static unsafe string ReadText(byte* source)
        { char* value=(char*)source;string result="";for(int index=0;value[index]!='\0';++index)result+=value[index];return result; }
        private static string Relative(string value)
        { return value.Substring(sPlayerSessionDirectory.Length+1).Replace('\\','/'); }
        public static unsafe void CompleteMailbox()
        {
            byte* request=sBufferPtr+17000;if(*(uint*)request!=1)return;
            uint operation=*(uint*)(request+4),offset=*(uint*)(request+12),result=1,error=0;
            string source=ReadText(request+16),destination=ReadText(request+2064),value;
            Calls.Add(operation+":"+source);
            switch(operation)
            {
                case 1: result=Local.ContainsKey(source)?0U:0xffffffffU;break;
                case 2: Local[destination]=Local[source];break;
                case 3: break;
                case 4: Local[source]+=destination;break;
                case 5:
                    value=Local[source];int count=Math.Min(1023,value.Length-(int)offset);
                    WriteNativeText(request+2064,value.Substring((int)offset,count),1024);result=(uint)count;break;
                case 6: Local[source]="";break;
                case 8: WriteNativeText(request+2064,"4:0123456789abcdef",1024);break;
                case 9: Remote[Relative(source)]=Local[source];break;
                case 10:
                    if(FailFetch){result=0;error=5;break;}
                    if(Remote.TryGetValue(Relative(source),out value))Local[source]=value;else result=2;
                    break;
                default: throw new Exception("Unexpected mailbox op "+operation);
            }
            *(uint*)(request+8)=result;*(uint*)(request+12)=error;*(uint*)request=2;
        }
        private static void Check(bool condition,string message)
        { ++Checks;if(!condition)throw new Exception(message); }
        private static void MustFail(Action action,string message)
        { bool failed=false;try{action();}catch(InvalidOperationException){failed=true;}Check(failed,message); }
        private static void Clear() { Calls.Clear();sNativeRequestBusy=false;FailFetch=false; }
        public static unsafe void Main()
        {
            IntPtr memory=Marshal.AllocHGlobal(156000);
            try
            {
                sBufferPtr=(byte*)memory.ToPointer();for(int index=0;index<156000;++index)sBufferPtr[index]=0;
                *(uint*)(sBufferPtr+12288)=0x3243504d;*(uint*)(sBufferPtr+12300)=1;
                Check(PlayerConfigurationReady&&PlayerNetworkTransportEnabled,"MPC2 identifies network transport without changing offsets");
                Check(PlayerMarker(1)=="TS3MP/v2:server-room-123:player-1"&&PlayerMarker(2).EndsWith(":player-2"),"network family markers identify server session and slot, no player host");
                string file=sPlayerSessionDirectory+"\\actions\\1-7.wire",payload=new string('x',2200)+" fim";
                WriteInteractionPayloadFile(file,payload);
                Check(Remote["actions/1-7.wire"]==payload,"complete multi-chunk payload is uploaded");
                Check(Calls[Calls.Count-1]=="9:"+file&&Calls.FindAll(delegate(string call){return call.StartsWith("9:");}).Count==1,"text uploads exactly once after all chunks");
                Local.Clear();Clear();string actual=ReadInteractionPayloadFile(file);
                Check(actual==payload&&Calls[0]=="10:"+file,"read fetches complete artifact into local cache before first chunk");
                Check(Calls.FindAll(delegate(string call){return call.StartsWith("10:");}).Count==1,"multi-chunk text read fetches only once");
                sPlayerSessionDirectory="C:\\cache-b\\server-room-123";Clear();string peerFile=sPlayerSessionDirectory+"\\actions\\1-7.wire";
                Check(ReadInteractionPayloadFile(peerFile)==payload&&!String.Equals(peerFile,file,StringComparison.OrdinalIgnoreCase),"second isolated client cache reads peer artifact solely from remote namespace");
                Clear();string missing=sPlayerSessionDirectory+"\\player-2.package";
                Check(!NativeFileExists(missing)&&Calls.Count==1&&Calls[0].StartsWith("10:"),"expected remote404 maps to missing without local fallback");
                FailFetch=true;MustFail(delegate{NativeFileExists(missing);},"connection/permission errors must not be reported as absent peer");
                Clear();MustFail(delegate{ReadInteractionPayloadFile(missing);},"required missing payload fails before a partial read");
                Clear();Local["C:\\EA\\own.package"]="body";string exported=sPlayerSessionDirectory+"\\player-1.package";
                NativeCopyFile("C:\\EA\\own.package",exported);
                Check(Calls.Count==2&&Calls[0].StartsWith("2:")&&Calls[1].StartsWith("9:")&&Remote["player-1.package"]=="body","family/inventory exports copy locally then upload before announcements");
                Clear();Local.Remove(exported);NativeCopyFile(exported,"C:\\Library\\peer.package");
                Check(Calls.Count==2&&Calls[0].StartsWith("10:")&&Calls[1].StartsWith("2:")&&Local["C:\\Library\\peer.package"]=="body","package imports fetch before copying to EA Library");
                Clear();Check(NativeFileFingerprint(exported)=="4:0123456789abcdef"&&Calls[0].StartsWith("10:")&&Calls[1].StartsWith("8:"),"inventory fingerprint checks fetched complete package");
                Check(!IsNetworkArtifactPath(sPlayerSessionDirectory+"-other\\x.wire"),"cache boundary does not match sibling prefix");
                Check(IsNetworkArtifactPath((sPlayerSessionDirectory+"\\actions\\ok.wire").ToUpperInvariant()),"cache path identity is case insensitive on Windows");
                MustFail(delegate{IsNetworkArtifactPath(sPlayerSessionDirectory+"\\..\\escape.wire");},"cache traversal is rejected before network request");
                *(uint*)(sBufferPtr+12288)=0x3143504d;sPlayerIdentity="host";Clear();
                Check(PlayerConfigurationReady&&!PlayerNetworkTransportEnabled&&PlayerMarker(2)=="TS3MP/v1:guest","legacy isolated fixtures retain their marker contract");
                string legacy=sPlayerSessionDirectory+"\\actions\\legacy.wire";WriteInteractionPayloadFile(legacy,"local");
                Check(!Calls.Exists(delegate(string call){return call.StartsWith("9:")||call.StartsWith("10:");}),"legacy mode does not invoke HTTP operations");
                Console.WriteLine("Network artifact managed transport: "+Checks+" checks passed against production mailbox/cache wrappers; no game launched.");
            }
            finally { sBufferPtr=null;Marshal.FreeHGlobal(memory); }
        }
    }
}
