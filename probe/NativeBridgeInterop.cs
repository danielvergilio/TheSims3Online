using System;
using Sims3.SimIFace;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        // The game's managed VM does not resolve arbitrary kernel32 P/Invokes.
        // Its existing ASI bridge executes bounded file requests on its worker.
        private static bool sNativeRequestBusy;

        private static unsafe void WriteNativeText(byte* destination, string value, int capacity)
        {
            if (value == null) value = String.Empty;
            if (value.Length >= capacity) throw new ArgumentException("native bridge text exceeds capacity");
            char* text = (char*)destination;
            for (int i = 0; i < value.Length; i++) text[i] = value[i];
            text[value.Length] = '\0';
        }

        private static unsafe uint NativeFileRequest(uint operation, string source, string destination)
        { return NativeFileRequest(operation, source, destination, 0); }

        private static unsafe uint NativeFileRequest(uint operation, string source, string destination, uint offset)
        {
            if (MultiplayerSessionFailed) throw new InvalidOperationException("multiplayer session already failed");
            if (sBufferPtr == null || !PlayerConfigurationReady) throw new InvalidOperationException("native bridge is not ready");
            // Requests may yield. Serialize tasks without holding a monitor across Sleep.
            int wait = 0;
            bool network = PlayerNetworkTransportEnabled;
            DateTime deadline = DateTime.UtcNow.AddSeconds(70);
            while (sNativeRequestBusy && (network ? DateTime.UtcNow < deadline && wait++ < 1000000 : wait++ < 600)) Simulator.Sleep(0);
            if (sNativeRequestBusy) throw new InvalidOperationException("native file bridge is busy");
            sNativeRequestBusy = true;
            byte* request = sBufferPtr + 17000;
            try
            {
                // A timed-out native operation may still be finishing; never overwrite it.
                wait = 0;
                while (*(uint*)request == 1 && (network ? DateTime.UtcNow < deadline && wait++ < 1000000 : wait++ < 600)) Simulator.Sleep(0);
                if (*(uint*)request == 1) throw new InvalidOperationException("native file bridge timeout");
                if (MultiplayerSessionFailed) throw new InvalidOperationException("multiplayer session failed while waiting for native bridge");
                WriteNativeText(request + 16, source, 1024);
                WriteNativeText(request + 2064, destination, 1024);
                *(uint*)(request + 4) = operation;
                *(uint*)(request + 8) = 0;
                *(uint*)(request + 12) = offset;
                *(uint*)request = 1;
                wait = 0;
                deadline = DateTime.UtcNow.AddSeconds(70);
                while (*(uint*)request != 2 && (network ? DateTime.UtcNow < deadline && wait++ < 1000000 : wait++ < 600)) Simulator.Sleep(0);
                if (*(uint*)request != 2) throw new InvalidOperationException("native file request timeout op=" + operation);
                uint result = *(uint*)(request + 8);
                uint error = *(uint*)(request + 12);
                *(uint*)request = 0;
                if (MultiplayerSessionFailed) throw new InvalidOperationException("multiplayer session failed during native request");
                if ((operation == 5 && error != 0) || (operation != 1 && operation != 5 && result == 0)) throw new InvalidOperationException("native file request failed op=" + operation + " win32=" + error);
                return result;
            }
            finally { sNativeRequestBusy = false; }
        }

        private static bool NativeFileExists(string path)
        {
            if (IsNetworkArtifactPath(path) && !FetchNetworkArtifact(path, true)) return false;
            uint attributes = NativeFileRequest(1, path, String.Empty);
            return attributes != 0xffffffff && (attributes & 0x10) == 0;
        }

        private static bool NativeCopyFile(string source, string destination)
        {
            if (IsNetworkArtifactPath(source)) FetchNetworkArtifact(source, false);
            if (NativeFileRequest(2, source, destination) == 0) return false;
            if (IsNetworkArtifactPath(destination)) UploadNetworkArtifact(destination);
            return true;
        }

        private static bool NativeCreateDirectory(string path)
        { return NativeFileRequest(3, path, String.Empty) != 0; }

        private static unsafe string NativeFileFingerprint(string path)
        {
            if (IsNetworkArtifactPath(path)) FetchNetworkArtifact(path, false);
            NativeFileRequest(8, path, String.Empty);
            char* source = (char*)(sBufferPtr + 17000 + 2064);
            System.Text.StringBuilder value = new System.Text.StringBuilder();
            for (int index = 0; index < 64; ++index)
            {
                char item = source[index];
                if (item == '\0')
                {
                    string result = value.ToString();
                    int split = result.IndexOf(':');
                    if (split <= 0 || result.Length - split - 1 != 16) throw new InvalidOperationException("invalid native file fingerprint");
                    for (int digit = 0; digit < result.Length; ++digit)
                    {
                        if (digit == split) continue;
                        char c = result[digit];
                        if (digit < split ? c < '0' || c > '9' : !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f')))
                            throw new InvalidOperationException("invalid native file fingerprint character");
                    }
                    return result;
                }
                value.Append(item);
            }
            throw new InvalidOperationException("unterminated native file fingerprint");
        }

        private static bool IsNetworkArtifactPath(string path)
        {
            if (!PlayerNetworkTransportEnabled || String.IsNullOrEmpty(path) || String.IsNullOrEmpty(sPlayerSessionDirectory)) return false;
            string root = sPlayerSessionDirectory.Replace('/', '\\').TrimEnd('\\') + "\\";
            string candidate = path.Replace('/', '\\');
            if (!candidate.StartsWith(root, StringComparison.OrdinalIgnoreCase)) return false;
            string relative = candidate.Substring(root.Length);
            // Launcher-only control file. It is private to this client and is
            // written before TS3 starts, rather than uploaded as room content.
            if (String.Equals(relative, "client-bootstrap.wire", StringComparison.OrdinalIgnoreCase)) return false;
            foreach (string segment in relative.Split('\\'))
                if (segment.Length == 0 || segment == "." || segment == ".." || segment.IndexOf(':') >= 0)
                    throw new InvalidOperationException("invalid network artifact cache path");
            return true;
        }

        private static void UploadNetworkArtifact(string path)
        {
            if (NativeFileRequest(9, path, String.Empty) != 1)
                throw new InvalidOperationException("network artifact upload was not accepted");
        }

        private static bool FetchNetworkArtifact(string path, bool allowMissing)
        {
            uint result = NativeFileRequest(10, path, String.Empty);
            if (result == 1) return true;
            if (result == 2 && allowMissing) return false;
            throw new InvalidOperationException("required network artifact is missing");
        }

        private static void WriteInteractionPayloadFile(string path, string text)
        {
            if (text.Length > 2097152) throw new ArgumentException("interaction payload too large");
            NativeCreateDirectory(sPlayerSessionDirectory + "\\actions");
            NativeFileRequest(6, path, String.Empty);
            for (int offset = 0; offset < text.Length; offset += 1023)
                NativeFileRequest(4, path, text.Substring(offset, Math.Min(1023, text.Length - offset)));
            if (IsNetworkArtifactPath(path)) UploadNetworkArtifact(path);
        }

        private static unsafe string ReadInteractionPayloadFile(string path)
        {
            if (IsNetworkArtifactPath(path)) FetchNetworkArtifact(path, false);
            System.Text.StringBuilder text = new System.Text.StringBuilder();
            uint offset = 0;
            while (offset < 2097152)
            {
                uint length = NativeFileRequest(5, path, String.Empty, offset);
                if (length > 1023) throw new InvalidOperationException("invalid native payload read length");
                char* source = (char*)(sBufferPtr + 17000 + 2064);
                for (int index = 0; index < length; index++) text.Append(source[index]);
                offset += length;
                if (length < 1023) return text.ToString();
            }
            throw new InvalidOperationException("interaction payload exceeds read limit");
        }

        private static unsafe void LogToNativeBridge(string message)
        {
            if (sBufferPtr == null) return;
            byte* queue = sBufferPtr + 24576;
            lock (sPublishLock)
            {
                uint write = *(uint*)queue, read = *(uint*)(queue + 4);
                if (unchecked(write - read) >= 64)
                { *(uint*)(queue + 8) = *(uint*)(queue + 8) + 1; return; }
                if (message == null) message = String.Empty;
                if (message.Length > 1023) message = message.Substring(0, 1023);
                WriteNativeText(queue + 16 + (write % 64) * 2048, message, 1024);
                *(uint*)queue = unchecked(write + 1);
            }
        }
    }
}
