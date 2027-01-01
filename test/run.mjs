// Bundles test/*.test.ts with esbuild into /tmp/opencode and runs them with node:test.
// CJS output: happy-dom (used by render.test.ts) requires node builtins dynamically.
import esbuild from "esbuild";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const outdir = "/tmp/opencode/table-total-test";
fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });

const files = fs.readdirSync("test").filter((f) => f.endsWith(".test.ts"));
await esbuild.build({
	entryPoints: files.map((f) => path.join("test", f)),
	bundle: true,
	platform: "node",
	format: "cjs",
	outdir,
	outExtension: { ".js": ".cjs" },
	target: "es2020",
	logLevel: "warning",
});

const built = fs.readdirSync(outdir).map((f) => path.join(outdir, f));
const res = spawnSync(process.execPath, ["--test", ...built], { stdio: "inherit" });
process.exit(res.status ?? 1);
