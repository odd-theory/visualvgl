import { beforeEach, describe, expect, it, vi } from 'vitest';
import { starterProject } from '../../../src/application/project/schema';

const fake = vi.hoisted(() => ({
  stores: new Map<string, Map<IDBValidKey, unknown>>(),
  version: 0,
}));
vi.mock('idb', () => {
  const store = (name: string) => ({
    get: async (key: IDBValidKey) => fake.stores.get(name)?.get(key),
    put: async (value: unknown, key?: IDBValidKey) => {
      const resolved = key ?? (value as { id: string }).id;
      fake.stores.get(name)!.set(resolved, structuredClone(value));
      return resolved;
    },
    delete: async (key: IDBValidKey) => {
      fake.stores.get(name)!.delete(key);
    },
  });
  return {
    openDB: async (_name: string, version: number, options: { upgrade: (db: unknown) => void }) => {
      const db = {
        objectStoreNames: { contains: (name: string) => fake.stores.has(name) },
        createObjectStore: (name: string) => {
          fake.stores.set(name, new Map());
        },
        get: (name: string, key: IDBValidKey) => store(name).get(key),
        put: (name: string, value: unknown, key?: IDBValidKey) => store(name).put(value, key),
        delete: (name: string, key: IDBValidKey) => store(name).delete(key),
        getAll: async (name: string) => [...fake.stores.get(name)!.values()],
        transaction: (names: string | string[]) => ({
          objectStore: (name: string) => store(name),
          ...(typeof names === 'string' ? store(names) : {}),
          done: Promise.resolve(),
        }),
        close: () => {},
      };
      if (version > fake.version) {
        options.upgrade(db);
        fake.version = version;
      }
      return db;
    },
    deleteDB: async () => {
      fake.stores.clear();
      fake.version = 0;
    },
  };
});

describe('local project library', () => {
  beforeEach(() => {
    fake.stores.clear();
    fake.version = 0;
    vi.resetModules();
  });
  it('migrates the previous active project without deleting its original record', async () => {
    fake.stores.set('projects', new Map([['active', structuredClone(starterProject)]]));
    fake.version = 1;
    const storage = await import('../../../src/application/persistence/persistence');
    const project = await storage.loadProject();
    expect(project?.name).toBe(starterProject.name);
    expect(fake.stores.get('projects')?.has('active')).toBe(true);
    expect(await storage.listLocalProjects()).toHaveLength(1);
    expect(storage.activeProjectId()).toBeTruthy();
  });
  it('keeps projects separate when saving and switching', async () => {
    const storage = await import('../../../src/application/persistence/persistence'),
      first = await storage.createLocalProject(structuredClone(starterProject)),
      second = await storage.createLocalProject({
        ...structuredClone(starterProject),
        name: 'Second',
      });
    await storage.saveProject({ ...structuredClone(starterProject), name: 'First updated' }, first);
    expect((await storage.readLocalProject(second)).name).toBe('Second');
    expect((await storage.openLocalProject(first)).name).toBe('First updated');
    expect(storage.activeProjectId()).toBe(first);
    await expect(storage.deleteLocalProject(first)).rejects.toThrow('active project');
    await storage.deleteLocalProject(second);
    expect(await storage.listLocalProjects()).toHaveLength(1);
  });
  it('preserves invalid saved data for recovery', async () => {
    fake.stores.set('projects', new Map([['active', { invalid: true }]]));
    fake.version = 1;
    const storage = await import('../../../src/application/persistence/persistence');
    await expect(storage.loadProject()).rejects.toThrow('preserved');
    expect(await storage.readSavedProject()).toEqual({ invalid: true });
  });
});
