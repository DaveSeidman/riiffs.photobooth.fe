import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const project = new URL(".", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", project), "utf8"));

function buildRevision() {
  if (/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA || "")) {
    return process.env.GITHUB_SHA.slice(0, 12);
  }
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
      cwd: project,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unversioned";
  }
}

export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __BOOTH_VERSION__: JSON.stringify(version),
    __BOOTH_BUILD_VERSION__: JSON.stringify(
      `v${version}${command === "serve" ? "-dev" : ""}+${buildRevision()}`,
    ),
  },
  base: process.env.VITE_BASE_PATH || "/",
  server: {
    port: 8080,
    strictPort: true,
    watch: { usePolling: true, interval: 300 },
  },
  preview: {
    port: 8080,
    strictPort: true,
  },
}));
