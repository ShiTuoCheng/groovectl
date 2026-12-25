import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import { afterEach, describe, expect, it } from "vitest";
import { listingFixture, statsFixture } from "../fixtures/marketplace.js";
import { marketplacePage, offerRow } from "../fixtures/marketplace-page.js";

const servers: ReturnType<typeof createServer>[] = [];
const tempDirectories: string[] = [];

afterEach(async () => {
  await Promise.all([
    ...servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) =>
            error === undefined ? resolve() : reject(error),
          );
        }),
    ),
    ...tempDirectories
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true })),
  ]);
});

describe("groovectl CLI", () => {
  it.skipIf(process.platform === "win32")(
    "runs the built executable directly after a clean build",
    async () => {
      const { stdout, stderr } = await promisify(execFile)(
        resolve("dist/bin/groovectl.js"),
        ["version", "--json"],
      );
      expect(stderr).toBe("");
      expect(JSON.parse(stdout)).toMatchObject({ version: "0.2.0" });
    },
  );

  it.each([
    {
      args: ["stats", "7"],
      path: "/marketplace/stats/7?curr_abbr=EUR",
      body: statsFixture,
      expected: { releaseId: 7, numForSale: 3 },
    },
    {
      args: ["listing", "get", "42"],
      path: "/marketplace/listings/42?curr_abbr=EUR",
      body: listingFixture,
      expected: {
        id: 42,
        seller: { username: "fixture-seller", rating: 99.5 },
      },
    },
    {
      args: ["fee", "45.00"],
      path: "/marketplace/fee/45.00/EUR",
      body: { value: 1.23, currency: "EUR" },
      expected: {
        price: { value: 45, currency: "EUR" },
        fee: { value: 1.23, currency: "EUR" },
      },
    },
  ])(
    "reads Marketplace through the built CLI: $path",
    async ({ args, path, body, expected }) => {
      const requests: string[] = [];
      const server = createServer((request, response) => {
        requests.push(`${request.method ?? ""} ${request.url ?? ""}`);
        expect(request.headers.authorization).toBe(
          "Discogs token=fake-marketplace-token",
        );
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      });
      servers.push(server);
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      const address = server.address() as AddressInfo;
      const result = await runCli(
        [
          "--token-stdin",
          "marketplace",
          ...args,
          "--currency",
          "EUR",
          "--json",
        ],
        {
          NODE_ENV: "test",
          GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
        },
        "fake-marketplace-token\n",
      );
      expect(result.code).toBe(0);
      expect(result.stderr).toBe("");
      expect(JSON.parse(result.stdout)).toMatchObject(expected);
      expect(result.stdout).not.toContain("fake-marketplace-token");
      expect(result.stdout).not.toContain("private-fixture");
      expect(requests).toEqual([`GET ${path}`]);
    },
  );

  it("parses saved marketplace HTML through the built CLI without network access", async () => {
    const dir = await mkdtemp(join(tmpdir(), "groovectl-e2e-html-"));
    tempDirectories.push(dir);
    const htmlPath = join(dir, "release-7.html");
    await writeFile(
      htmlPath,
      marketplacePage([
        offerRow({ id: 42, country: "United Kingdom", price: "80.00" }),
        offerRow({ id: 43, country: "United States", price: "50.00" }),
      ]),
    );
    const result = await runCli(
      [
        "marketplace",
        "listings",
        "7",
        "--html",
        htmlPath,
        "--ships-from",
        "United Kingdom",
        "--json",
      ],
      { NODE_ENV: "test", GROOVECTL_CONFIG_DIR: dir },
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toContain("saved HTML");
    expect(JSON.parse(result.stdout)).toMatchObject([
      {
        id: 42,
        releaseId: 7,
        price: { value: 80, currency: "GBP" },
        marketplaceUrl: "https://www.discogs.com/sell/item/42",
        source: "html",
      },
    ]);
  });

  it("outputs compact CLI schema and JSON errors through the built CLI", async () => {
    const schemaRes = await runCli(["schema", "--compact"]);
    expect(schemaRes.code).toBe(0);
    expect(schemaRes.stderr).toBe("");
    const schema = JSON.parse(schemaRes.stdout) as {
      name: string;
      commands: Array<{ path: string }>;
    };
    expect(schema.name).toBe("groovectl");
    expect(schema.commands.map((entry) => entry.path)).toContain(
      "marketplace price-suggestions",
    );

    const errRes = await runCli([
      "--error-format",
      "json",
      "release",
      "get",
      "not-a-number",
    ]);
    expect(errRes.code).toBe(2);
    expect(errRes.stdout).toBe("");
    expect(JSON.parse(errRes.stderr)).toMatchObject({
      error: {
        code: "GROOVECTL_USAGE",
        kind: "usage",
        exitCode: 2,
      },
    });
  });

  it("reads marketplace price suggestions through the built CLI", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/marketplace/price_suggestions/7");
      expect(request.headers.authorization).toBe("Discogs token=fake-token");
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          "Very Good Plus (VG+)": { value: 42.5, currency: "USD" },
          "Near Mint (NM or M-)": { value: 75, currency: "USD" },
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      ["--token-stdin", "marketplace", "price-suggestions", "7", "--json"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual([
      {
        releaseId: 7,
        grade: "NM",
        condition: "Near Mint (NM or M-)",
        price: { value: 75, currency: "USD" },
      },
      {
        releaseId: 7,
        grade: "VG+",
        condition: "Very Good Plus (VG+)",
        price: { value: 42.5, currency: "USD" },
      },
    ]);
  });

  it("prints machine-readable version information", async () => {
    const result = await runCli(["version", "--json"]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      version: "0.2.0",
      platform: process.platform,
      arch: process.arch,
    });
    expect(result.stderr).toBe("");
  });

  it("gets an anonymous release as JSON", async () => {
    const authHeaders: Array<string | undefined> = [];
    const server = createServer((request, response) => {
      authHeaders.push(request.headers.authorization);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: 7,
          title: "Local Fixture",
          artists: [{ name: "Fixture Artist" }],
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;

    const result = await runCli(
      ["--fields", "id,title", "release", "get", "7", "--json"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
    );

    expect(authHeaders).toEqual([undefined]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      id: 7,
      title: "Local Fixture",
    });
    expect(Object.keys(JSON.parse(result.stdout) as object)).toEqual([
      "id",
      "title",
    ]);
    expect(result.stderr).toBe("");
  });

  it("uses exit code 2 and a stable prefix for invalid input", async () => {
    const result = await runCli(["release", "get", "not-an-id"]);
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("GROOVECTL_USAGE:");
    expect(result.stderr).toContain("expected a positive integer");
  });

  it("validates a stdin token without printing it", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/oauth/identity");
      expect(request.headers.authorization).toBe("Discogs token=fake-token");
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: 8,
          username: "fixture-user",
          resource_url: "https://api.discogs.com/users/fixture-user",
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      ["--token-stdin", "auth", "status", "--json"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain("fake-token");
    expect(JSON.parse(result.stdout)).toEqual({
      authenticated: true,
      username: "fixture-user",
      source: "stdin",
    });
  });

  it("searches directly with the temporary token without a separate identity lookup", async () => {
    const requests: string[] = [];
    const server = createServer((request, response) => {
      requests.push(request.url ?? "");
      expect(request.headers.authorization).toBe("Discogs token=fake-token");
      response.writeHead(200, { "content-type": "application/json" });
      expect(request.url).toContain("/database/search?");
      response.end(
        JSON.stringify({
          pagination: {
            page: 1,
            pages: 1,
            per_page: 50,
            items: 1,
            urls: {},
          },
          results: [
            {
              id: 9,
              type: "release",
              title: "Fixture Artist - Fixture Album",
              resource_url: "https://api.discogs.com/releases/9",
            },
          ],
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      [
        "--token-stdin",
        "search",
        "Fixture Album",
        "--type",
        "release",
        "--json",
      ],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain("fake-token");
    expect(requests).toHaveLength(1);
    expect(JSON.parse(result.stdout)).toMatchObject([
      { id: 9, type: "release", title: "Fixture Artist - Fixture Album" },
    ]);
  });

  it("gets a public master without authentication", async () => {
    const seen: Array<{ url: string | undefined; auth: string | undefined }> =
      [];
    const server = createServer((request, response) => {
      seen.push({ url: request.url, auth: request.headers.authorization });
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: 1,
          title: "Fixture Master",
          main_release: 2,
          resource_url: "https://api.discogs.com/masters/1",
          uri: "/master/1",
          artists: [{ name: "Fixture Artist" }],
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(["master", "get", "1", "--json"], {
      NODE_ENV: "test",
      GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
    });
    expect(seen).toEqual([{ url: "/masters/1", auth: undefined }]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      id: 1,
      title: "Fixture Master",
      artists: ["Fixture Artist"],
    });
  });

  it("lists public label releases as JSONL", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/labels/4/releases?per_page=50");
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          pagination: { page: 1, pages: 1, per_page: 50, items: 1, urls: {} },
          releases: [
            {
              id: 5,
              title: "Fixture Release",
              artist: "Fixture Artist",
              resource_url: "https://api.discogs.com/releases/5",
            },
          ],
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      ["label", "releases", "4", "--format", "jsonl"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      id: 5,
      title: "Fixture Release",
    });
  });

  it("shows a collection add dry-run without sending a write request", async () => {
    const methods: string[] = [];
    const server = createServer((request, response) => {
      methods.push(request.method ?? "");
      expect(request.url).toBe("/oauth/identity");
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: 8,
          username: "fixture-user",
          resource_url: "https://api.discogs.com/users/fixture-user",
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      ["--token-stdin", "collection", "add", "7", "--dry-run", "--json"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      action: "collection.add",
      releaseId: 7,
      dryRun: true,
    });
    expect(methods).toEqual(["GET"]);
  });

  it("refuses a non-interactive destructive write without --yes", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/oauth/identity");
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: 8,
          username: "fixture-user",
          resource_url: "https://api.discogs.com/users/fixture-user",
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      ["--token-stdin", "wantlist", "remove", "7", "--json"],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(10);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("GROOVECTL_CONFIRMATION_REQUIRED");
  });

  it("adds to the wantlist through the documented PUT endpoint", async () => {
    const server = createServer((request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      if (request.url === "/oauth/identity") {
        response.end(
          JSON.stringify({
            id: 8,
            username: "fixture-user",
            resource_url: "https://api.discogs.com/users/fixture-user",
          }),
        );
        return;
      }
      expect(request.method).toBe("PUT");
      expect(request.url).toBe(
        "/users/fixture-user/wants/7?rating=5&notes=priority",
      );
      response.end(
        JSON.stringify({
          id: 7,
          rating: 5,
          notes: "priority",
          resource_url: "https://api.discogs.com/users/fixture-user/wants/7",
          basic_information: {
            id: 7,
            title: "Fixture Album",
            resource_url: "https://api.discogs.com/releases/7",
            artists: [{ name: "Fixture Artist" }],
          },
        }),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address() as AddressInfo;
    const result = await runCli(
      [
        "--token-stdin",
        "wantlist",
        "add",
        "7",
        "--rating",
        "5",
        "--notes",
        "priority",
        "--json",
      ],
      {
        NODE_ENV: "test",
        GROOVECTL_API_BASE_URL: `http://127.0.0.1:${String(address.port)}`,
      },
      "fake-token\n",
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      id: 7,
      rating: 5,
      notes: "priority",
    });
  });
});

async function runCli(
  args: readonly string[],
  env: NodeJS.ProcessEnv = {},
  input?: string,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.DISCOGS_TOKEN;
  const child = spawn(process.execPath, ["dist/bin/groovectl.js", ...args], {
    cwd: process.cwd(),
    env: { ...childEnv, GROOVECTL_DISABLE_KEYRING: "1", ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });

  child.stdin.end(input);

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    stderr += chunk;
  });
  const [code] = (await once(child, "exit")) as [number | null];
  return { code, stdout, stderr };
}
