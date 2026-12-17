import { cpSync, rmSync } from "node:fs";

const target = process.argv[2] ?? "chrome";
if (target !== "chrome") {
  console.error(`Unknown target: ${target} (expected: chrome)`);
  process.exit(1);
}

rmSync("dist", { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ["src/popup.ts", "src/content.ts", "src/background.ts"],
  outdir: "dist",
  target: "browser",
  format: "iife",
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

cpSync("public", "dist", { recursive: true });
