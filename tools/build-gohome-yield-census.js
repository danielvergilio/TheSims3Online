const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'artifacts/save-resume-investigation/yield-census');
fs.mkdirSync(dir,{recursive:true});
let source=fs.readFileSync(path.join(root,'artifacts/gate-yield-fix/GoHomeAdmissionProbe.cs'),'utf8').replace(/\r\n/g,'\n');
source=source.replace('using System.Reflection;', 'using System.Reflection;\nusing TaskControl = ScriptCore.TaskControl;\nusing TaskContext = ScriptCore.TaskContext;\nusing TaskFrame = ScriptCore.TaskFrame;\nusing NativeYieldingCall = ScriptCore.NativeYieldingCall;');
source=source.replace('public static class GoHomeAdmissionProbe','public static class GoHomeYieldCensus');
source=source.replace('TS3MP_GOHOME_PROBE','TS3MP_YIELD_CENSUS');
const old='deadline = DateTime.UtcNow.AddSeconds(40);\n                while (DateTime.UtcNow < deadline && !(bool)failed.GetValue(null)) Simulator.Sleep(1);';
const census=`deadline = DateTime.UtcNow.AddSeconds(140);
                int samples = 0, nativeSamples = 0, saveableSamples = 0;
                string previous = null;
                DateTime next = DateTime.UtcNow;
                bool sawRunning = false;
                while (DateTime.UtcNow < deadline && !(bool)failed.GetValue(null))
                {
                    Simulator.Sleep(1);
                    if (DateTime.UtcNow < next) continue;
                    next = DateTime.UtcNow.AddMilliseconds(250);
                    if (actor.CurrentInteraction == interaction) sawRunning = true;
                    TaskContext context;
                    if (!TaskControl.GetTaskContext(actor.ObjectId.Value, false, out context)) continue;
                    NativeYieldingCall owned = context.mNativeYieldCall == 0 ? null : new NativeYieldingCall(context.mNativeYieldCall);
                    try
                    {
                        samples++;
                        bool saveable = owned != null && owned.CanBeSaved;
                        if (owned != null) nativeSamples++;
                        if (saveable) saveableSamples++;
                        string signature = "native=" + (owned != null) + " saveable=" + saveable + " sleep=" + context.mSleepTicks + " frames=";
                        if (context.mFrames != null)
                            foreach (TaskFrame frame in context.mFrames)
                            {
                                MethodBase method = MethodBase.GetMethodFromHandle(frame.mMethodHandle);
                                signature += method.DeclaringType.FullName + "::" + method.Name + ";";
                            }
                        if (signature != previous) { Log("sample actor=" + actor.ObjectId.Value + " " + signature); previous = signature; }
                    }
                    finally { if (owned != null) owned.Dispose(); }
                    if (sawRunning && actor.CurrentInteraction == null && actor.InteractionQueue.Count == 0) break;
                }
                Log("census samples=" + samples + " nativeSamples=" + nativeSamples + " saveableSamples=" + saveableSamples + " sawRunning=" + sawRunning);`;
if(!source.includes(old))throw Error('Expected original observation loop missing');
source=source.replace(old,census);
const file=path.join(dir,'GoHomeYieldCensus.cs');fs.writeFileSync(file,source);
const output=path.join(dir,'TS3MP.GoHomeYieldCensus.dll');
const refs=['mscorlib','SimIFace','Sims3GameplaySystems','UI','ScriptCore'].map(n=>'/reference:'+path.join(root,'artifacts/references',n+'.dll'));
const result=spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',['/nologo','/noconfig','/target:library','/platform:x86','/nostdlib+',...refs,'/reference:'+path.join(root,'artifacts/s3mm-interaction-observer/S3MM.Helper.dll'),'/out:'+output,file],{cwd:root,encoding:'utf8'});
process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
if(result.error)throw result.error;if(result.status!==0)process.exit(result.status);
fs.writeFileSync(path.join(dir,'build.json'),JSON.stringify({purpose:'Capture-only census of real GoHome task; no task restore, graph write or SaveGame',dllSha256:crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex')},null,2)+'\n');
console.log('GoHome yield census compiled; not installed.');
