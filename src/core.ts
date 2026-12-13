/**
 * Pure Web-standard core entry point (`groovectl/core`).
 *
 * Exports Discogs API client, domain services, Zod schemas, types, and the
 * Cheerio-based Marketplace HTML parser without pulling in Node-only CLI,
 * filesystem, or OS keyring modules. Safe for Cloudflare Workers, Deno, Bun,
 * browsers, and Node.js runtimes.
 */

export * from "./errors/app-error.js";
export * from "./http/request.js";

export * from "./discogs/schemas.js";
export * from "./discogs/database-schemas.js";
export * from "./discogs/user-schemas.js";
export * from "./discogs/marketplace-schemas.js";
export * from "./discogs/client.js";
export * from "./discogs/marketplace-page.js";

export * from "./domain/release.js";
export * from "./domain/search-result.js";
export * from "./domain/database-resource.js";
export * from "./domain/user-resource.js";
export * from "./domain/marketplace.js";

export * from "./app/database-service.js";
export * from "./app/collection-service.js";
export * from "./app/wantlist-service.js";
export * from "./app/user-service.js";
export * from "./app/user-mappers.js";
export * from "./app/marketplace-service.js";
