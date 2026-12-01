import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { DriverRegistry } from "../src/engines/registry.js";
import type { EngineDriver } from "../src/engines/driver.js";
import { ENGINE_CAPABILITIES } from "../src/engines/capabilities.js";
import { ENGINE_VERSIONS, compareEngineVersion } from "../src/engines/versions.js";
import type { EngineDetectionResult, EngineId } from "../src/engines/types.js";

const ALL_ENGINE_IDS: readonly EngineId[] = [
  "claude",
  "codex",
  "copilot",
  "antigravity",
  "opencode",
  "workbuddy",
  "openai-compat",
  "custom-acp",
];

function makeDetection(id: EngineId): EngineDetectionResult {
  return {
    engine: id,
    label: `Label ${id}`,
    installed: true,
    binaryPath: `/usr/local/bin/${id}`,
    version: "1.0.0",
    versionStatus: "tested",
    authenticated: false,
    models: [{ id: "model-1", label: "Model 1" }],
    modelsSource: "live",
  };
}

function makeDriver(id: EngineId, overrides: Partial<EngineDriver> = {}): EngineDriver {
  return {
    id,
    label: `Label ${id}`,
    provider: "test",
    capabilities: ENGINE_CAPABILITIES[id],
    versionPin: ENGINE_VERSIONS[id],
    detect: async () => makeDetection(id),
    probeVersion: async () => ({
      version: "1.0.0",
      status: "tested",
      minimum: ENGINE_VERSIONS[id].minimum,
      target: ENGINE_VERSIONS[id].target,
    }),
    discoverModels: async () => ({ models: [{ id: "model-1", label: "Model 1" }], modelsSource: "live" }),
    runTurn: async () => ({ text: "" }),
    abortSession: async () => {},
    ...overrides,
  };
}

describe("DriverRegistry", () => {
  it("getInstance returns one shared instance", () => {
    const a = DriverRegistry.getInstance();
    assert.ok(a instanceof DriverRegistry);
    assert.strictEqual(DriverRegistry.getInstance(), a);
  });

  it("register stores a driver, get resolves it, list preserves registration order", () => {
    const registry = new DriverRegistry();
    const claude = makeDriver("claude");
    const codex = makeDriver("codex");

    registry.register(claude);
    registry.register(codex);

    assert.strictEqual(registry.get("claude"), claude);
    assert.strictEqual(registry.get("codex"), codex);
    assert.equal(registry.get("opencode"), undefined);
    assert.deepEqual(registry.list(), [claude, codex]);
    // A registered driver carries its engine's static capability flags.
    assert.strictEqual(registry.require("claude").capabilities, ENGINE_CAPABILITIES.claude);
  });

  it("rejects duplicate registration for the same engine id", () => {
    const registry = new DriverRegistry();
    registry.register(makeDriver("claude"));
    assert.throws(() => registry.register(makeDriver("claude")), {
      message: "Engine driver already registered for id: claude",
    });
    assert.equal(registry.list().length, 1);
  });

  it("require names the missing driver instead of returning undefined", () => {
    const registry = new DriverRegistry();
    assert.throws(() => registry.require("opencode"), {
      message: "Unregistered engine driver: 'opencode'. Check DriverRegistry initialization.",
    });

    const opencode = makeDriver("opencode");
    registry.register(opencode);
    assert.strictEqual(registry.require("opencode"), opencode);
  });

  it("detectAll aggregates detection results across every registered driver", async () => {
    const registry = new DriverRegistry();
    for (const id of ["claude", "codex", "opencode"] as const) registry.register(makeDriver(id));

    const results = await registry.detectAll();

    assert.deepEqual(
      results.map((r) => r.engine),
      ["claude", "codex", "opencode"],
    );
    assert.deepEqual(
      results.map((r) => r.installed),
      [true, true, true],
    );
    assert.equal(results[0].label, "Label claude");
    assert.deepEqual(results[0].models, [{ id: "model-1", label: "Model 1" }]);
  });

  it("detectAll keeps the batch alive when one driver's detect rejects", async () => {
    const registry = new DriverRegistry();
    registry.register(makeDriver("claude"));
    registry.register(
      makeDriver("codex", {
        detect: async () => {
          throw new Error("probe exploded");
        },
      }),
    );
    registry.register(makeDriver("opencode"));

    const results = await registry.detectAll();

    assert.deepEqual(
      results.map((r) => r.engine),
      ["claude", "codex", "opencode"],
    );
    const failed = results[1];
    assert.equal(failed.installed, false);
    assert.equal(failed.versionStatus, "unchecked");
    assert.equal(failed.modelsSource, "error");
    assert.match(failed.modelsMessage ?? "", /probe exploded/);
    assert.equal(results[0].installed, true);
    assert.equal(results[2].installed, true);
  });

  it("discoverAllModels maps each engine id to its discovery", async () => {
    const registry = new DriverRegistry();
    registry.register(makeDriver("claude"));
    registry.register(
      makeDriver("codex", {
        discoverModels: async () => ({ models: [{ id: "o3", label: "o3" }], modelsSource: "live" }),
      }),
    );

    const all = await registry.discoverAllModels();

    assert.deepEqual(Object.keys(all), ["claude", "codex"]);
    assert.deepEqual(all.claude.models, [{ id: "model-1", label: "Model 1" }]);
    assert.equal(all.claude.modelsSource, "live");
    assert.deepEqual(all.codex.models, [{ id: "o3", label: "o3" }]);
  });

  it("discoverAllModels reports a failing driver as an error without dropping the others", async () => {
    const registry = new DriverRegistry();
    registry.register(makeDriver("claude"));
    registry.register(
      makeDriver("codex", {
        discoverModels: async () => {
          throw new Error("model list unavailable");
        },
      }),
    );

    const all = await registry.discoverAllModels();

    assert.deepEqual(Object.keys(all), ["claude", "codex"]);
    assert.equal(all.claude.modelsSource, "live");
    assert.deepEqual(all.codex, {
      models: [],
      modelsSource: "error",
      modelsMessage: "model list unavailable",
    });
  });
});

describe("ENGINE_VERSIONS pin matrix", () => {
  it("covers exactly the eight engine ids", () => {
    assert.deepEqual(Object.keys(ENGINE_VERSIONS).sort(), [...ALL_ENGINE_IDS].sort());
  });

  it("pins target, minimum and probe args per engine", () => {
    const expected: Record<EngineId, { target: string; minimum: string; probeArgs: readonly string[] }> = {
      claude: { target: "latest", minimum: "2.1.267", probeArgs: ["--version"] },
      opencode: { target: "2.2.5", minimum: "1.19.4", probeArgs: ["--version"] },
      codex: { target: "0.167.0", minimum: "0.146.0", probeArgs: ["--version"] },
      copilot: { target: "1.0.106", minimum: "1.0.103", probeArgs: ["--version"] },
      antigravity: { target: "0.8.2", minimum: "0.7.0", probeArgs: ["--version"] },
      workbuddy: { target: "1.2.0", minimum: "1.0.0", probeArgs: ["--version"] },
      "openai-compat": { target: "v1", minimum: "v1", probeArgs: [] },
      "custom-acp": { target: "acp-1.0", minimum: "acp-1.0", probeArgs: ["--version"] },
    };
    for (const id of ALL_ENGINE_IDS) {
      const pin = ENGINE_VERSIONS[id];
      assert.equal(pin.target, expected[id].target, `target for ${id}`);
      assert.equal(pin.minimum, expected[id].minimum, `minimum for ${id}`);
      assert.deepEqual(pin.probeArgs, expected[id].probeArgs, `probeArgs for ${id}`);
    }
  });

  it("declares ACP handshake args only for the ACP-capable CLIs", () => {
    const withAcp = ALL_ENGINE_IDS.filter((id) => ENGINE_VERSIONS[id].acpArgs !== undefined);
    assert.deepEqual([...withAcp].sort(), ["copilot", "custom-acp", "opencode"]);
    assert.deepEqual(ENGINE_VERSIONS.opencode.acpArgs, ["acp"]);
    assert.deepEqual(ENGINE_VERSIONS.copilot.acpArgs, ["--acp", "--stdio"]);
    assert.deepEqual(ENGINE_VERSIONS["custom-acp"].acpArgs, ["--acp"]);
  });

  it("parseVersion extracts the first semver from probe output", () => {
    assert.equal(ENGINE_VERSIONS.claude.parseVersion("2.1.267\n"), "2.1.267");
    assert.equal(ENGINE_VERSIONS.claude.parseVersion("Claude Code 2.1.311 (build abc)"), "2.1.311");
    assert.equal(ENGINE_VERSIONS.claude.parseVersion("no digits here"), null);
    assert.equal(ENGINE_VERSIONS["custom-acp"].parseVersion("0.5.1"), "0.5.1");
    assert.equal(ENGINE_VERSIONS["custom-acp"].parseVersion("no semver"), "acp-1.0");
    assert.equal(ENGINE_VERSIONS["openai-compat"].parseVersion("anything"), "v1");
  });
});

describe("compareEngineVersion (version probe)", () => {
  const cases: Array<[EngineId, string, string]> = [
    // exact target, between minimum and target, below minimum, above target
    ["codex", "0.167.0", "tested"],
    ["codex", "0.150.0", "tested"],
    ["codex", "0.145.0", "older"],
    ["codex", "0.168.0", "newer"],
    // prerelease precedence: a prerelease sorts below the same-numbered release
    ["codex", "0.146.0-rc.1", "older"],
    ["codex", "0.167.0-beta.1", "tested"],
    ["opencode", "2.2.5-rc.1", "tested"],
    // build metadata is ignored, a leading "v" is accepted
    ["codex", "0.167.0+exp.sha.5114f85", "tested"],
    ["codex", "v0.167.0", "tested"],
    // "latest" target can never be exceeded; symbolic pins match exactly
    ["claude", "2.1.0", "older"],
    ["claude", "9.9.9", "tested"],
    ["openai-compat", "v1", "tested"],
    ["custom-acp", "acp-1.0", "tested"],
    ["custom-acp", "0.9.0", "tested"],
    // invalid semver never produces a pass/fail verdict
    ["codex", "not-a-version", "unknown"],
    ["codex", "1.2", "unknown"],
    ["codex", "1.2.3.4", "unknown"],
    ["codex", "", "unknown"],
  ];

  for (const [engine, version, expected] of cases) {
    it(`${engine} ${JSON.stringify(version)} -> ${expected}`, () => {
      assert.equal(compareEngineVersion(version, ENGINE_VERSIONS[engine]), expected);
    });
  }

  // Synthetic pins reach the semver identifier ordering that fixed release-only pins cannot.
  const prereleasePin = (target: string, minimum: string) => ({
    target,
    minimum,
    probeArgs: [] as readonly string[],
    parseVersion: (s: string): string | null => s,
  });

  it("orders prerelease identifiers by semver rules", () => {
    // numeric identifiers compare numerically (lexically "2" would wrongly beat "10")
    assert.equal(compareEngineVersion("1.2.3-10", prereleasePin("1.2.3-2", "1.2.3-1")), "newer");
    assert.equal(compareEngineVersion("1.2.3-2", prereleasePin("1.2.3-10", "1.2.3-1")), "tested");
    // numeric identifiers sort below alphanumeric ones (semver §11.4)
    assert.equal(compareEngineVersion("1.2.3-2", prereleasePin("1.2.3-alpha", "1.2.3-alpha")), "older");
    // alphanumeric identifiers compare lexically
    assert.equal(compareEngineVersion("1.2.3-rc.1", prereleasePin("1.2.3-rc.2", "1.2.3-alpha")), "tested");
    // a release outranks any prerelease of the same version
    assert.equal(compareEngineVersion("1.2.3", prereleasePin("1.2.3-rc.1", "1.2.3-alpha")), "newer");
  });
});
