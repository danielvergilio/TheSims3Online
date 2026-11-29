using System;
using System.IO;
using System.Collections.Generic;
using s3pi.Interfaces;
using s3pi.Package;

class InventoryLoadingAudio {
    static int Main(string[] args) {
        if (args.Length == 0) { Console.Error.WriteLine("Usage: inventory-loading-audio.exe PACKAGE ..."); return 2; }
        ulong[] targets = {0x1933D430BEC861C5UL, 0xBBE372153FE38478UL,
            0x8CB37E834E9197EDUL, 0x5F25B76F5ABC0A0BUL, 0x256AE5702699875EUL};
        foreach (string name in args) {
            IPackage package = Package.OpenPackage(0, Path.GetFullPath(name), false);
            int audio = 0, tuning = 0;
            try {
                var byInstance = new Dictionary<ulong, List<IResourceIndexEntry>>();
                foreach (IResourceIndexEntry entry in package.GetResourceList) {
                    if (!byInstance.ContainsKey(entry.Instance)) byInstance[entry.Instance] = new List<IResourceIndexEntry>();
                    byInstance[entry.Instance].Add(entry);
                    if (entry.ResourceType == 0x01EEF63A || entry.ResourceType == 0x01A527DB) audio++;
                    if (entry.ResourceType == 0x8070223D) tuning++;
                }
                foreach (ulong target in targets) if (byInstance.ContainsKey(target)) {
                    foreach (IResourceIndexEntry entry in byInstance[target]) {
                        Console.WriteLine("{0}: {1:X8}-{2:X8}-{3:X16} size={4}", Path.GetFileName(name), entry.ResourceType, entry.ResourceGroup, entry.Instance, entry.Memsize);
                        if (entry.ResourceType != 0x8070223D) continue;
                        using (Stream stream = ((Package)package).GetResource(entry)) {
                            byte[] data = new byte[(int)stream.Length];
                            stream.Read(data, 0, data.Length);
                            Console.WriteLine("  hex: {0}", BitConverter.ToString(data));
                            var matches = new HashSet<ulong>();
                            for (int offset = 0; offset + 8 <= data.Length; offset++) {
                                ulong value = BitConverter.ToUInt64(data, offset);
                                if (!matches.Add(value) || !byInstance.ContainsKey(value)) continue;
                                foreach (IResourceIndexEntry match in byInstance[value])
                                    Console.WriteLine("  ref@{0}: {1:X8}-{2:X8}-{3:X16}", offset, match.ResourceType, match.ResourceGroup, match.Instance);
                            }
                        }
                    }
                }
                Console.WriteLine("{0}: {1} audio resources, {2} AUDTUN resources", Path.GetFileName(name), audio, tuning);
            } finally {Package.ClosePackage(0, package);}
        }
        return 0;
    }
}
