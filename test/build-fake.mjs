import * as esbuild from "esbuild";
import { cpSync, rmSync, writeFileSync } from "node:fs";
rmSync("test/dist", { recursive: true, force: true });
cpSync("dist", "test/dist", { recursive: true });
await esbuild.build({ entryPoints: ["src/app.js"], bundle: true, splitting: true, format: "esm", outdir: "test/dist",
  alias: { "firebase/app": "./test/fake/app.js", "firebase/auth": "./test/fake/auth.js", "firebase/firestore": "./test/fake/firestore.js" } });
writeFileSync("test/dist/config.js", 'window.CLANCY_FIREBASE={apiKey:"fake"};');
