import path from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }

  if (specifier.startsWith("@backend/")) {
    const relPath = specifier.slice("@backend/".length);
    const fullPath = path.join(PROJECT_ROOT, "src", "backend", relPath.endsWith(".js") ? relPath : `${relPath}.js`);
    return nextResolve(pathToFileURL(fullPath).href, context);
  }

  if (specifier.startsWith("@/")) {
    const relPath = specifier.slice("@/".length);
    const fullPath = path.join(PROJECT_ROOT, "src", relPath.endsWith(".js") ? relPath : `${relPath}.js`);
    return nextResolve(pathToFileURL(fullPath).href, context);
  }

  return nextResolve(specifier, context);
}
