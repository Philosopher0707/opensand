import type { EngineDriver } from "./driver.js";
import type { EngineDetectionResult, EngineId } from "./types.js";
import type { ModelDiscovery } from "./model-discovery.js";

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Registry of engine drivers: registration, lookup, and aggregate detection/model discovery.
 * One broken engine must not blank the whole detection screen: a failing driver degrades to
 * an error result of its own (modelsSource "error") while the batch survives.
 */
export class DriverRegistry {
  private static instance: DriverRegistry | null = null;
  private readonly drivers = new Map<EngineId, EngineDriver>();

  public static getInstance(): DriverRegistry {
    if (!DriverRegistry.instance) {
      DriverRegistry.instance = new DriverRegistry();
    }
    return DriverRegistry.instance;
  }

  public register(driver: EngineDriver): void {
    if (this.drivers.has(driver.id)) {
      throw new Error(`Engine driver already registered for id: ${driver.id}`);
    }
    this.drivers.set(driver.id, driver);
  }

  public get(id: EngineId): EngineDriver | undefined {
    return this.drivers.get(id);
  }

  public require(id: EngineId): EngineDriver {
    const driver = this.drivers.get(id);
    if (!driver) {
      throw new Error(`Unregistered engine driver: '${id}'. Check DriverRegistry initialization.`);
    }
    return driver;
  }

  public list(): EngineDriver[] {
    return Array.from(this.drivers.values());
  }

  public async detectAll(): Promise<EngineDetectionResult[]> {
    return Promise.all(
      this.list().map(async (driver): Promise<EngineDetectionResult> => {
        try {
          return await driver.detect();
        } catch (err) {
          return {
            engine: driver.id,
            label: driver.label,
            installed: false,
            binaryPath: null,
            version: null,
            versionStatus: "unchecked",
            authenticated: false,
            models: [],
            modelsSource: "error",
            modelsMessage: errorMessage(err),
          };
        }
      }),
    );
  }

  public async discoverAllModels(): Promise<Record<string, ModelDiscovery>> {
    const entries = await Promise.all(
      this.list().map(async (driver): Promise<readonly [EngineId, ModelDiscovery]> => {
        try {
          return [driver.id, await driver.discoverModels()];
        } catch (err) {
          return [driver.id, { models: [], modelsSource: "error", modelsMessage: errorMessage(err) }];
        }
      }),
    );
    return Object.fromEntries(entries);
  }
}
