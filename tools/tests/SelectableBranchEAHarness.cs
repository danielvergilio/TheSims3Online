using System;
using System.Globalization;
using System.IO;
using System.Reflection;
using Sims3.Gameplay.Core;
using Sims3.SimIFace;

internal static class SelectableBranchEAHarness
{
    private static string sReferences;
    private static int sAssertions;
    private sealed class FixedRandom : IRandom
    {
        public double Value;
        public int Calls;
        public double NextDouble() { ++Calls;return Value; }
    }
    private static void Require(bool value,string message) { ++sAssertions;if(!value)throw new Exception(message); }
    public static int Main(string[] args)
    {
        try
        {
            sReferences=args[0];AppDomain.CurrentDomain.AssemblyResolve+=delegate(object sender,ResolveEventArgs request)
            {string file=Path.Combine(sReferences,new AssemblyName(request.Name).Name+".dll");return File.Exists(file)?Assembly.LoadFrom(file):null;};
            Run(Double.Parse(args[1],CultureInfo.InvariantCulture));return 0;
        }
        catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
    }
    private static void Run(double adapted)
    {
        FieldInfo provider=typeof(RandomGen).GetField("gRandomGen",BindingFlags.Static|BindingFlags.NonPublic);
        object original=provider.GetValue(null);FixedRandom random=new FixedRandom {Value=adapted};provider.SetValue(null,random);
        try
        {
            Require(adapted>=0.0&&adapted<1.0,"production adapter preserves IRandom double range");
            Require(RandomUtil.GetFloat(0f,100f)==100f,"actual EA GetFloat rounds the adapter to exact 100");
            Require(!RandomUtil.RandomChance(0f),"actual EA zero chance remains false");
            Require(!RandomUtil.RandomChance(30f),"actual EA NPC chance remains false");
            Require(!RandomUtil.RandomChance(100f),"actual EA strict comparison makes chance100 false at adapted100");
            Require(RandomUtil.RandomChance(101f),"out-of-range chance would violate equivalence and must be rejected by production guard");
            Require(random.Calls==5,"actual helpers consumed exactly the expected scalar draws, without native random provider");
            Console.WriteLine("selectable branch EA helpers: "+sAssertions+" assertions passed against real RandomUtil/GetFloat; no game launched");
        }
        finally {if(Object.ReferenceEquals(provider.GetValue(null),random))provider.SetValue(null,original);}
    }
}
