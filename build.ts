import {
  cpSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { zipSync } from "fflate";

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

function zipDirectory(dir: string, zipPath: string): void {
  rmSync(zipPath, { force: true });
  const files: Record<string, Uint8Array> = {};

  for (const entry of readdirSync(dir, { recursive: true })) {
    const relativePath = entry.toString().replace(/\\/g, "/");
    const fullPath = `${dir}/${relativePath}`;
    if (
      relativePath.endsWith(".DS_Store") ||
      !statSync(fullPath).isFile()
    ) {
      continue;
    }
    files[relativePath] = new Uint8Array(readFileSync(fullPath));
  }

  writeFileSync(zipPath, zipSync(files, { level: 9 }));
}

async function build(target: Target): Promise<void> {
  const outdir = `dist/${target}`;
  console.log(`[${target}] cleaning ${outdir}`);
  rmSync(outdir, { recursive: true, force: true });

  console.log(`[${target}] bundling src/popup.ts, src/content.ts`);
  const result = await Bun.build({
    entrypoints: ["src/popup.ts", "src/content.ts"],
    outdir,
    target: "browser",
    format: "iife",
  });

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }

  console.log(`[${target}] copying public/`);
  cpSync("public", outdir, { recursive: true });

  const base = JSON.parse(readFileSync("manifests/base.json", "utf8"));
  const patch = JSON.parse(readFileSync(`manifests/${target}.json`, "utf8"));
  const merged = { ...base, ...patch };
  const version = merged.version;
  console.log(`[${target}] writing manifest.json (v${version})`);
  writeFileSync(
    `${outdir}/manifest.json`,
    `${JSON.stringify(merged, null, 2)}\n`,
  );

  const zipPath = `dist/md-clipper-${target}-${version}.zip`;
  zipDirectory(outdir, zipPath);
  console.log(`[${target}] zipped -> ${zipPath}`);
}

for (const t of targets) {
  await build(t);
}

console.log(`Done: ${targets.join(", ")}`);
