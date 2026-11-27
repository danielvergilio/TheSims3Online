// Targeted fallback: REA's automatic analysis left these registered icalls undefined.
// No executable writes. Imports into a separate, disposable analysis project.
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;

public class NativeTaskDecompile extends GhidraScript {
  public void run() throws Exception {
    String[] args = getScriptArgs();
    Path out = Paths.get(args[0]);
    Files.createDirectories(out);
    long[] addresses = {0xd83dd0L,0xd84360L,0xd838c0L,0xd83950L,0x7429f0L,0x742c70L,0xd83680L,0xd838a0L,0x7d3f70L,0x7d4420L,0x7d3ec0L,0xe51f20L,0xe52b90L,0xe85390L};
    if (args.length > 1) {
      addresses = new long[args.length-1];
      for(int i=1;i<args.length;i++) addresses[i-1]=Long.parseLong(args[i].replace("0x",""),16);
    }
    DecompInterface decompiler = new DecompInterface();
    decompiler.openProgram(currentProgram);
    try {
      for (long value : addresses) {
        Address address = toAddr(value);
        disassemble(address);
        Function f = getFunctionAt(address);
        if (f == null) f = createFunction(address, "candidate_" + Long.toHexString(value));
        if (f == null) throw new Exception("Cannot define candidate " + address);
        StringBuilder assembly = new StringBuilder();
        InstructionIterator instructions = currentProgram.getListing().getInstructions(f.getBody(),true);
        while (instructions.hasNext()) {
          Instruction instruction = instructions.next();
          assembly.append(instruction.getAddress()).append(" ").append(instruction).append("\n");
        }
        Files.writeString(out.resolve(Long.toHexString(value)+".asm"),assembly.toString(),StandardCharsets.UTF_8);
        DecompileResults result = decompiler.decompileFunction(f,60,monitor);
        String code = result.decompileCompleted() ? result.getDecompiledFunction().getC() : "ERROR: "+result.getErrorMessage();
        Files.writeString(out.resolve(Long.toHexString(value)+".c"),code,StandardCharsets.UTF_8);
        println("TASK-CANDIDATE " + address + " body=" + f.getBody() + " decompiled=" + result.decompileCompleted());
      }
    } finally { decompiler.dispose(); }
  }
}
