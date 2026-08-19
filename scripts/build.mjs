import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const executable = process.platform === "win32" ? "vinext.cmd" : "vinext";
copyFileSync(new URL("../public/pdf.worker.min.mjs", import.meta.url), new URL("../public/pdf.worker.min.js", import.meta.url));
const result = spawnSync(executable, ["build"], { encoding: "utf8", shell: process.platform === "win32" });
process.stdout.write(result.stdout || "");
process.stderr.write(result.stderr || "");

if (result.status === 0) process.exit(0);

const indexPath = new URL("../dist/client/index.html", import.meta.url);
const completedStaticExport = existsSync(indexPath)
  && readFileSync(indexPath, "utf8").includes("منصة ذكية لقراءة المستندات")
  && (result.stdout || "").includes("Build complete");
const knownWindowsShutdownAssertion = process.platform === "win32"
  && `${result.stdout || ""}\n${result.stderr || ""}`.includes("UV_HANDLE_CLOSING");

if (completedStaticExport && knownWindowsShutdownAssertion) {
  process.stderr.write("\n[build] Static export completed; ignored the known Vinext Windows shutdown assertion raised after output generation.\n");
  process.exit(0);
}

process.exit(result.status ?? 1);
