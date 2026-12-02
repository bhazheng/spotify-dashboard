import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const cwd = process.cwd();
const outDir = join(cwd, "build", "worker");
mkdirSync(outDir, { recursive: true });

// Choose cargo toolchain: on Windows without MSVC link.exe, fall back to GNU toolchain
function resolveCargoPrefix() {
  if (process.platform === "win32") {
    try {
      const toolchains = execSync("rustup toolchain list", { encoding: "utf8" });
      if (toolchains.includes("stable-x86_64-pc-windows-gnu")) {
        return "cargo +stable-x86_64-pc-windows-gnu";
      }
    } catch {
      // fall through to default cargo
    }
  }
  return "cargo";
}

const cargoCmd = resolveCargoPrefix();
const release = !process.argv.includes("--dev");
const profileFlag = release ? "--release" : "";
const profileDir = release ? "release" : "debug";

console.log(`[build-worker] Compiling spotify-vault-worker (${profileDir}) for wasm32-unknown-unknown...`);
execSync(`${cargoCmd} build --target wasm32-unknown-unknown ${profileFlag}`, {
  cwd,
  stdio: "inherit",
});

const wasmPath = join(cwd, "target", "wasm32-unknown-unknown", profileDir, "spotify_vault_worker.wasm");
if (!existsSync(wasmPath)) {
  throw new Error(`Expected compiled wasm at ${wasmPath}`);
}

console.log("[build-worker] Running wasm-bindgen...");
execSync(
  `wasm-bindgen --no-typescript --target bundler --out-dir "${outDir}" --out-name index "${wasmPath}"`,
  { cwd, stdio: "inherit" }
);

const bgWasm = join(outDir, "index_bg.wasm");
const finalWasm = join(outDir, "index.wasm");
if (existsSync(bgWasm)) {
  copyFileSync(bgWasm, finalWasm);
}

// Inspect index.js to determine exact import specifier used by wasm-bindgen 0.2.x
const indexJsPath = join(outDir, "index.js");
const indexJs = existsSync(indexJsPath) ? readFileSync(indexJsPath, "utf8") : "";
const hasWbgSetWasm = indexJs.includes("__wbg_set_wasm");

// Build Cloudflare WorkerEntrypoint ES module shim compatible with worker 0.5.x
const shim = `import * as imports from "./index_bg.js";
export * from "./index_bg.js";
import wasmModule from "./index.wasm";
import { WorkerEntrypoint } from "cloudflare:workers";

const instance = new WebAssembly.Instance(wasmModule, {
  "./index_bg.js": imports,
});

${hasWbgSetWasm ? "imports.__wbg_set_wasm(instance.exports);" : ""}
instance.exports.__wbindgen_start?.();

export { wasmModule };

class Entrypoint extends WorkerEntrypoint {
  async fetch(request) {
    return await imports.fetch(request, this.env, this.ctx);
  }

  async queue(batch) {
    return await imports.queue(batch, this.env, this.ctx);
  }

  async scheduled(event) {
    return await imports.scheduled(event, this.env, this.ctx);
  }
}

const EXCLUDE_EXPORT = [
  "IntoUnderlyingByteSource",
  "IntoUnderlyingSink",
  "IntoUnderlyingSource",
  "MinifyConfig",
  "PolishConfig",
  "R2Range",
  "RequestRedirect",
  "fetch",
  "queue",
  "scheduled",
  "getMemory",
];

for (const k of Object.keys(imports)) {
  if (!EXCLUDE_EXPORT.includes(k) && !k.startsWith("__")) {
    Entrypoint.prototype[k] = imports[k];
  }
}

export default Entrypoint;
`;

writeFileSync(join(outDir, "shim.mjs"), shim, "utf8");
console.log("[build-worker] Built build/worker/shim.mjs + index.wasm successfully.");
