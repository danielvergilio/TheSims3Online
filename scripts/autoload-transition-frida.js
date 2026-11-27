// Experimental native state-machine redirect, no UI input or managed package.
const image = Process.getModuleByName('TS3W.exe');
const va = value => image.base.add(value - 0x400000);
const filename = Memory.allocUtf16String('Sunset Valley.sims3');
const requestLoadWorld = new NativeFunction(va(0xec7540), 'void', ['pointer','pointer'], 'mscdecl');
let redirected = false;
Interceptor.attach(va(0xec70a0), {
  onEnter(args) { this.machine = args[0]; },
  onLeave() {
    if (redirected) return;
    redirected = true;
    send({event:'redirect-main-menu',pid:Process.id,tid:this.threadId,machine:this.machine.toString(),save:'Sunset Valley.sims3'});
    requestLoadWorld(this.machine, filename);
    send({event:'load-world-queued',pendingState:this.machine.add(0x30).readU32().toString(16)});
  }
});
Interceptor.attach(va(0xab14b0), {
  onEnter(args) { send({event:'native-load-begin',pid:Process.id,tid:this.threadId,info:args[0].toString()}); },
  onLeave(ret) { send({event:'native-load-end',result:ret.toInt32()&255}); }
});
send({event:'autoload-armed',pid:Process.id,base:image.base.toString()});
