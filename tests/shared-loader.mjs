import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("/shared/")) {
      const cleanPath = specifier.split("?")[0].split("#")[0].slice(1);
      const url = pathToFileURL(path.join(repoRoot, cleanPath)).href;
      return { shortCircuit: true, url };
    }
    return nextResolve(specifier, context);
  }
});
