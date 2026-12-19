import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { starterProject } from '../../src/application/project/schema';
import {
  clearProjectStorage,
  createLocalProject,
  deleteLocalProject,
  listLocalProjects,
  loadProject,
  openLocalProject,
  readLocalProject,
  saveProject,
} from '../../src/application/persistence/persistence';

beforeEach(async () => clearProjectStorage());
afterEach(async () => clearProjectStorage());

describe('IndexedDB project storage integration', () => {
  it('migrates a version-one database and preserves the legacy record', async () => {
    const legacy = await openDB('visualvgl-local', 1, {
      upgrade(db) {
        db.createObjectStore('projects');
      },
    });
    await legacy.put('projects', structuredClone(starterProject), 'active');
    legacy.close();
    expect((await loadProject())?.name).toBe(starterProject.name);
    expect(await listLocalProjects()).toHaveLength(1);
    const db = await openDB('visualvgl-local', 2);
    expect(await db.get('projects', 'active')).toEqual(starterProject);
    db.close();
  });

  it('persists separate projects and guards against deleting the active project', async () => {
    const first = await createLocalProject(structuredClone(starterProject));
    const second = await createLocalProject({ ...structuredClone(starterProject), name: 'Second' });
    await saveProject({ ...structuredClone(starterProject), name: 'First updated' }, first);
    expect((await readLocalProject(second)).name).toBe('Second');
    expect((await openLocalProject(first)).name).toBe('First updated');
    await expect(deleteLocalProject(first)).rejects.toThrow('active project');
    await deleteLocalProject(second);
    expect((await listLocalProjects()).map((item) => item.name)).toEqual(['First updated']);
  });
});
