// Bundles src/main.js plus src/core/loom-core.js into main.js.
// Obsidian and Electron modules stay external; zero Node built-ins are bundled.
import fs from "node:fs";
import esbuild from "esbuild";

if (!fs.existsSync("src/main.js")) {
  console.error("[build] src/main.js not found.");
  process.exit(1);
}

await esbuild.build({
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2020",
  minify: true,
  keepNames: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  banner: { js: "/* Evidence Loom (MIT) - bundled build */" },
  outfile: "main.js",
  logLevel: "info",
});
