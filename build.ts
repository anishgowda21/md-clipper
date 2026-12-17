import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const TARGETS = ["chrome", "firefox"] as const;
type Target = (typeof TARGETS)[number];

const requested = process.argv[2];
if (requested !== undefined && !TARGETS.includes(requested as Target)) {
  console.error(
    `Unknown target: ${requested} (expected: chrome | firefox, or no argument to build both)`,
  );
  process.exit(1);
}

const targets = requested ? [requested as Target] : [...TARGETS];

async function build(target: Target): Promise<void> {
  const outdir = `dist/${target}`;
  rmSync(outdir, { recursive: true, force: true });

  const result = await Bun.build({
    entrypoints: ["src/popup.ts", "src/content.ts", "src/background.ts"],
    outdir,
    target: "browser",
    format: "iife",
  });

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }

  cpSync("public", outdir, { recursive: true });

  if (target === "firefox") {
    const base = JSON.parse(readFileSync("public/manifest.json", "utf8"));
    const patch = JSON.parse(readFileSync("manifests/firefox.json", "utf8"));
    const merged = { ...base, ...patch };
    writeFileSync(
      `${outdir}/manifest.json`,
      `${JSON.stringify(merged, null, 2)}\n`,
    );
  }
}

for (const t of targets) {
  await build(t);
}
