using System;
using System.Runtime.InteropServices;
class BridgeInteropTest
{
    [DllImport("TS3ModBridge.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern int TS3PublishEvent(uint type, ulong sim, ulong actor, ulong target);
    [DllImport("TS3ModBridge.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern int TS3ReadEvent(out uint type, out ulong sim, out ulong actor, out ulong target);
    [DllImport("TS3ModBridge.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern uint TS3DroppedEvents();
    [DllImport("TS3ModBridge.dll", CallingConvention = CallingConvention.StdCall)]
    static extern uint TS3TransmitEvents(IntPtr ignored);
    static int Main(string[] args)
    {
        const ulong id = 18446744073709551600UL;
        if (args.Length == 1 && args[0] == "network")
        {
            if (TS3PublishEvent(2, id, 123, 456) != 1 || TS3PublishEvent(3, 5, 6, 7) != 1) return 10;
            uint status = TS3TransmitEvents(IntPtr.Zero);
            uint kind; ulong s, a, t;
            if (status != 0 || TS3ReadEvent(out kind, out s, out a, out t) != 0) return 11;
            Console.WriteLine("TRANSMISSAO PONTE: OK");
            return 0;
        }
        if (TS3PublishEvent(2, id, 123, 456) != 1) return 1;
        uint type; ulong sim, actor, target;
        if (TS3ReadEvent(out type, out sim, out actor, out target) != 1 || type != 2 || sim != id || actor != 123 || target != 456) return 2;
        if (TS3ReadEvent(out type, out sim, out actor, out target) != 0) return 3;
        for (uint i = 0; i < 256; i++) if (TS3PublishEvent(i, i, i + 1, i + 2) != 1) return 4;
        if (TS3PublishEvent(999, 0, 0, 0) != 0 || TS3DroppedEvents() != 1) return 5;
        for (uint i = 0; i < 256; i++) if (TS3ReadEvent(out type, out sim, out actor, out target) != 1 || type != i || sim != i || actor != i + 1 || target != i + 2) return 6;
        Console.WriteLine("PONTE C# x86 -> DLL NATIVA: OK; FIFO 256; overflow registrado; IDs 64 bits preservados");
        return 0;
    }
}
