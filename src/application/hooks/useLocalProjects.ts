'use client';
import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../state/store';
import { parseProject, starterProject, type Project } from '../project/schema';
import {
  clearProjectStorage,
  initializeLocalProject,
  createLocalProject,
  readLocalProject,
  openLocalProject,
  deleteLocalProject,
  listLocalProjects,
  saveProject,
} from '../persistence/persistence';

/** Own local project loading, switching, recovery and autosave. */
export function useLocalProjects(onReset: () => void, onResetError: (error: unknown) => void) {
  const state = useEditor();
  const { project, dirty } = state;
  const [saveStatus, setSaveStatus] = useState('Loading…');
  const [activeLocalId, setActiveLocalId] = useState<string | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipAutoSaveRef = useRef(false);
  useEffect(() => {
    if (!storageReady || !activeLocalId) return;
    if (skipAutoSaveRef.current) {
      skipAutoSaveRef.current = false;
      return;
    }
    const id = activeLocalId;
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = null;
      if (skipAutoSaveRef.current) return;
      saveProject(project, id)
        .then(() => setSaveStatus('Saved'))
        .catch(() => setSaveStatus('Save failed'));
    }, 400);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    };
  }, [project, storageReady, activeLocalId]);
  useEffect(() => {
    if (dirty) setSaveStatus('Saving…');
  }, [dirty]);
  const setProject = state.setProject;
  useEffect(() => {
    let cancelled = false;
    initializeLocalProject(parseProject(structuredClone(starterProject)))
      .then(({ project, id }) => {
        if (cancelled) return;
        setProject(project);
        setActiveLocalId(id);
        setSaveStatus('Saved');
        setStorageReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setSaveStatus('Recovery required');
          setRecoveryRequired(true);
        }
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [setProject]);
  const pauseAndSave = async () => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    setStorageReady(false);
    if (activeLocalId) await saveProject(useEditor.getState().project, activeLocalId);
  };
  const openProject = async (id: string) => {
    try {
      await pauseAndSave();
      const project = await openLocalProject(id);
      state.setProject(project);
      setActiveLocalId(id);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const duplicateProject = async (id: string) => {
    try {
      await pauseAndSave();
      const original = await readLocalProject(id),
        project = { ...original, name: `${original.name} copy` };
      const nextId = await createLocalProject(project);
      state.setProject(project);
      setActiveLocalId(nextId);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const deleteProject = async (id: string) => {
    if (id !== activeLocalId) {
      await deleteLocalProject(id);
      return;
    }
    try {
      await pauseAndSave();
      const others = (await listLocalProjects()).filter((item) => item.id !== id);
      let project: Project, nextId: string;
      if (others.length) {
        nextId = others[0].id;
        project = await openLocalProject(nextId);
      } else {
        project = parseProject(structuredClone(starterProject));
        nextId = await createLocalProject(project);
      }
      state.setProject(project);
      setActiveLocalId(nextId);
      setSaveStatus('Saved');
      await deleteLocalProject(id);
    } finally {
      setStorageReady(true);
    }
  };
  const renameProject = async (id: string, name: string) => {
    try {
      await pauseAndSave();
      if (id === activeLocalId) {
        state.mutate((p) => ({ ...p, name }));
        await saveProject(useEditor.getState().project, id);
      } else {
        const project = await readLocalProject(id);
        await saveProject({ ...project, name }, id);
      }
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const createProject = async (project: Project) => {
    try {
      await pauseAndSave();
      const id = await createLocalProject(project);
      state.setProject(project);
      setActiveLocalId(id);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const resetLocalData = async () => {
    try {
      skipAutoSaveRef.current = true;
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      setStorageReady(false);
      await clearProjectStorage();
      const fresh = parseProject(structuredClone(starterProject)),
        id = await createLocalProject(fresh);
      setActiveLocalId(id);
      setRecoveryRequired(false);
      state.setProject(fresh);
      setStorageReady(true);
      setSaveStatus('Local data cleared');
      onReset();
    } catch (error) {
      skipAutoSaveRef.current = false;
      onResetError(error);
    }
  };
  return {
    saveStatus,
    activeLocalId,
    storageReady,
    initialLoading,
    recoveryRequired,
    setRecoveryRequired,
    openProject,
    duplicateProject,
    deleteProject,
    renameProject,
    createProject,
    resetLocalData,
  };
}
