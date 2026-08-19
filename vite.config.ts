import vinext from "vinext";
import { defineConfig } from "vite";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] || "";
const isAccountSite = repositoryName.toLowerCase().endsWith(".github.io");
const configuredBasePath = process.env.GITHUB_PAGES_BASE_PATH?.trim();
const pagesBase = configuredBasePath
  ? `/${configuredBasePath.replace(/^\/+|\/+$/g, "")}/`
  : process.env.GITHUB_ACTIONS === "true" && repositoryName && !isAccountSite
    ? `/${repositoryName}/`
    : "/";

export default defineConfig({
    base: pagesBase,
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [vinext()],
});
