import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as core from "../../src/core.js";

const distRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../dist");

function collectStaticImports(entryFile: string): Set<string> {
  const visitedFiles = new Set<string>();
  const externalSpecifiers = new Set<string>();
  const queue = [resolve(entryFile)];
  const importPattern =
    /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?["']([^"']+)["']/gu;

  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined || visitedFiles.has(file)) continue;
    visitedFiles.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (specifier === undefined) continue;
      if (specifier.startsWith(".")) {
        queue.push(resolve(dirname(file), specifier));
      } else {
        externalSpecifiers.add(specifier);
      }
    }
  }
  return externalSpecifiers;
}

describe("groovectl/core subpath export", () => {
  it("exports DiscogsClient, domain services, schemas, and parseMarketplacePage", () => {
    expect(core.DiscogsClient).toBeTypeOf("function");
    expect(core.DatabaseService).toBeTypeOf("function");
    expect(core.CollectionService).toBeTypeOf("function");
    expect(core.WantlistService).toBeTypeOf("function");
    expect(core.UserService).toBeTypeOf("function");
    expect(core.MarketplaceService).toBeTypeOf("function");
    expect(core.AppError).toBeTypeOf("function");
    expect(core.parseMarketplacePage).toBeTypeOf("function");
    expect(core.gradeRank).toBeTypeOf("function");
    expect(core.normalizeMediaCondition("NM")).toBe("Near Mint (NM or M-)");
    expect(core.normalizeSleeveCondition("Generic")).toBe("Generic");
    expect(core.releaseSchema).toBeDefined();
    expect(core.marketplaceStatsSchema).toBeDefined();
  });

  it("stays purely Web-standard with no Node-only or CLI dependencies in dist/core.js", () => {
    const externalSpecifiers = collectStaticImports(
      resolve(distRoot, "core.js"),
    );
    expect([...externalSpecifiers].sort()).toEqual([
      "css-select",
      "htmlparser2",
      "zod",
    ]);
    for (const specifier of externalSpecifiers) {
      expect(specifier.startsWith("node:")).toBe(false);
    }
  });
});
