// Node'un src içindeki TypeScript dosyalarını doğrudan okuyabilmesi için "@/..." adreslerini çözer.
// Kullanım: node --import ./scripts/lib/alias.mjs betik.mjs   (Node 22.18 ve sonrası)
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src");

registerHooks({
  resolve(specifier, context, next) {
    let base = null;
    if (specifier.startsWith("@/")) base = join(src, specifier.slice(2));
    else if (specifier.startsWith("./") && context.parentURL?.includes("/src/")) base = join(dirname(fileURLToPath(context.parentURL)), specifier);
    if (base && !/\.[a-z]+$/.test(specifier)) {
      for (const file of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
        if (existsSync(file)) return { url: pathToFileURL(file).href, shortCircuit: true, format: "module-typescript" };
      }
    }
    return next(specifier, context);
  },
});
