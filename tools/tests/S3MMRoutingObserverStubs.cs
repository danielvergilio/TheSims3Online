using System;
using System.Collections.Generic;

// Test doubles only. Never reference these in the in-game observer build.
namespace S3MM
{
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class OnLoadAttribute : Attribute { }
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class OnUnloadAttribute : Attribute { }
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class WatcherAttribute : Attribute
    {
        public readonly string Target;
        public WatcherAttribute(string target) { Target = target; }
    }
    public static class Hook
    {
        public static Action<object> Next;
        public static int ForwardCalls, LastArgumentCount;
        public static object LastSelf;
        public static object CallNext(object self, params object[] args)
        {
            ++ForwardCalls;
            LastSelf = self;
            LastArgumentCount = args.Length;
            if (Next != null) Next(self);
            return null; // The observed original has a void return contract.
        }
    }
    public static class Log
    {
        public static readonly List<string> Lines = new List<string>();
        public static bool Throw;
        public static void Info(string message)
        {
            if (Throw) throw new InvalidOperationException("Test log failure");
            Lines.Add(message);
        }
    }
}
