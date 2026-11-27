// Frida: RVA coordinates are deliberately distinct from absolute image VAs.
const image = Process.getModuleByName('TS3W.exe');
const atVa = va => image.base.add(va - 0x400000);
function safeString(p) { try { return p.isNull() ? null : p.readUtf16String(200); } catch (_) { return null; } }
for (const va of [0x742a50, 0x743680, 0x743470]) {
  Interceptor.attach(atVa(va), {
    onEnter(args) {
      this.tag = va.toString(16);
      send({event:'entry', va:this.tag, tid:this.threadId,
        ecx:this.context.ecx.toString(), edx:this.context.edx.toString(),
        args:[args[0].toString(),args[1].toString(),args[2].toString()],
        strings:[safeString(args[0]),safeString(args[1]),safeString(args[2])],
        backtrace:Thread.backtrace(this.context,Backtracer.ACCURATE).map(p=>({address:p.toString(),symbol:DebugSymbol.fromAddress(p).toString()}))});
    },
    onLeave(retval) { send({event:'return',va:this.tag,value:retval.toString()}); }
  });
}
send({event:'ready',base:image.base.toString(),globals:{loadManager:atVa(0x11ecbc4).readPointer().toString(),game:atVa(0x11edc30).readPointer().toString()},modules:Process.enumerateModules().filter(m=>/mono|sims3common|clr/i.test(m.name)).map(m=>({name:m.name,base:m.base.toString(),path:m.path}))});
