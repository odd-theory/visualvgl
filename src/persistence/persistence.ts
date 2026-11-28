import { deleteDB, openDB } from 'idb';
import { Project, parseProject } from '../domain/document/model';

export type LocalProject = { id: string; name: string; updatedAt: number };
type StoredProject = LocalProject & { project: unknown };
let dbPromise: ReturnType<typeof openDB> | undefined;
let activeId: string | null = null;
const getDb = () =>
  dbPromise ??
  (dbPromise = openDB('visualvgl-local', 2, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects');
      if (!db.objectStoreNames.contains('library'))
        db.createObjectStore('library', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    },
  }));
const readValid = (value: unknown): Project => {
  try {
    return parseProject(value);
  } catch {
    throw new Error(
      'The saved project could not be validated. Its data has been preserved in local storage.',
    );
  }
};
export function activeProjectId() {
  return activeId;
}
export async function readSavedProject(): Promise<unknown> {
  const db = await getDb();
  const id = activeId || (await db.get('meta', 'active'));
  if (id) {
    const entry = (await db.get('library', id)) as StoredProject | undefined;
    if (entry) return entry.project;
  }
  return db.get('projects', 'active');
}
export async function createLocalProject(project: Project): Promise<string> {
  const validated = readValid(project),
    id = crypto.randomUUID(),
    db = await getDb(),
    tx = db.transaction(['library', 'meta'], 'readwrite');
  await tx.objectStore('library').put({
    id,
    name: validated.name,
    updatedAt: Date.now(),
    project: validated,
  } satisfies StoredProject);
  await tx.objectStore('meta').put(id, 'active');
  await tx.done;
  activeId = id;
  return id;
}
export async function saveProject(project: Project, id: string | null = activeId) {
  if (!id) throw new Error('No local project is open.');
  const validated = readValid(project),
    db = await getDb(),
    tx = db.transaction('library', 'readwrite'),
    store = tx.objectStore('library');
  if (!(await store.get(id))) {
    await tx.done;
    throw new Error('The local project no longer exists.');
  }
  await store.put({
    id,
    name: validated.name,
    updatedAt: Date.now(),
    project: validated,
  } satisfies StoredProject);
  await tx.done;
}
let loading: Promise<Project | null> | undefined;
export function loadProject(): Promise<Project | null> {
  return (
    loading ??
    (loading = loadProjectOnce().finally(() => {
      loading = undefined;
    }))
  );
}
async function loadProjectOnce(): Promise<Project | null> {
  const db = await getDb(),
    id = (await db.get('meta', 'active')) as string | undefined;
  if (id) {
    activeId = id;
    const entry = (await db.get('library', id)) as StoredProject | undefined;
    if (!entry) throw new Error('The active project is missing from local storage.');
    return readValid(entry.project);
  }
  const legacy = await db.get('projects', 'active');
  if (!legacy) return null;
  const project = readValid(legacy);
  await createLocalProject(project);
  return project;
}
let initializing: Promise<{ project: Project; id: string }> | undefined;
export function initializeLocalProject(
  fallback: Project,
): Promise<{ project: Project; id: string }> {
  return (
    initializing ??
    (initializing = (async () => {
      const project = await loadProject();
      if (project && activeId) return { project, id: activeId };
      const id = await createLocalProject(fallback);
      return { project: fallback, id };
    })().finally(() => {
      initializing = undefined;
    }))
  );
}
export async function readLocalProject(id: string): Promise<Project> {
  const db = await getDb(),
    entry = (await db.get('library', id)) as StoredProject | undefined;
  if (!entry) throw new Error('The local project no longer exists.');
  return readValid(entry.project);
}
export async function listLocalProjects(): Promise<LocalProject[]> {
  const db = await getDb(),
    entries = (await db.getAll('library')) as StoredProject[];
  return entries
    .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function openLocalProject(id: string): Promise<Project> {
  const db = await getDb(),
    entry = (await db.get('library', id)) as StoredProject | undefined;
  if (!entry) throw new Error('The local project no longer exists.');
  const project = readValid(entry.project);
  await db.put('meta', id, 'active');
  activeId = id;
  return project;
}
export async function deleteLocalProject(id: string): Promise<void> {
  if (id === activeId) throw new Error('Open another project before deleting the active project.');
  const db = await getDb();
  await db.delete('library', id);
}
export async function clearProjectStorage() {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = undefined;
  }
  activeId = null;
  await deleteDB('visualvgl-local');
}
