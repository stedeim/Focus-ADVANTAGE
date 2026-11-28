import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { ensureProfile, saveProfile, type CloudProfile, type ProfilePatch } from '../services/cloudProfile';
import {
  WORKSPACE_FIELDS, emptyWorkspace, hydrateWorkspace, readWorkspace, writeWorkspace,
  type WorkspaceData, type WorkspaceDraft, type WorkspaceField,
} from '../lib/workspaceStore';

export type SaveStatus = 'local' | 'saving' | 'cloud' | 'error';
type Services = { load: (user: User) => Promise<CloudProfile>; save: (id: string, patch: ProfilePatch) => Promise<boolean> };
const services: Services = { load: ensureProfile, save: saveProfile };
type View = {
  owner: string; phase: 'loading' | 'ready' | 'error'; draft: WorkspaceDraft;
  statuses: Record<WorkspaceField, SaveStatus>; storageFailed: boolean;
};
const statuses = (status: SaveStatus): View['statuses'] => ({ onboarding: status, current_mission: status, last_review: status, streak: status });
const blank = (owner: string): View => ({ owner, phase: 'loading', draft: { data: emptyWorkspace(), dirty: {} }, statuses: statuses('local'), storageFailed: false });

export function useWorkspace(user: User | null, ready: boolean, api: Services = services) {
  const owner = user ? `user:${user.id}` : 'guest';
  const latestOwner = useRef(owner);
  latestOwner.current = owner;
  const [view, setView] = useState<View>(() => blank(owner));
  const current = useRef(view);
  const request = useRef(0);
  const saveTail = useRef(Promise.resolve());
  const [reload, setReload] = useState(0);
  const [revision, setRevision] = useState(0);
  const publish = (next: View) => { current.current = next; setView(next); };

  useEffect(() => {
    const generation = ++request.current;
    saveTail.current = Promise.resolve();
    if (!ready) { publish(blank(owner)); return; }
    const local = readWorkspace(owner);
    if (!user) { publish({ ...blank(owner), phase: 'ready', draft: local }); return; }
    publish({ ...blank(owner), draft: local });
    const activeUser = user;
    void api.load(activeUser).then((profile) => {
      if (request.current !== generation || latestOwner.current !== owner) return;
      const draft = hydrateWorkspace(profile, local);
      const nextStatuses = statuses('cloud');
      for (const field of WORKSPACE_FIELDS) if (draft.dirty[field]) nextStatuses[field] = 'saving';
      publish({ owner, phase: 'ready', draft, statuses: nextStatuses, storageFailed: !writeWorkspace(owner, draft) });
      if (Object.keys(draft.dirty).length) setRevision((value) => value + 1);
    }).catch(() => {
      if (request.current === generation && latestOwner.current === owner) publish({ ...blank(owner), phase: 'error', draft: local });
    });
    return () => { request.current += 1; };
  }, [owner, ready, reload, api]);

  useEffect(() => {
    if (!user || !ready || current.current.owner !== owner || current.current.phase !== 'ready') return;
    const generation = request.current;
    const activeUserId = user.id;
    const timeout = window.setTimeout(() => {
      saveTail.current = saveTail.current.catch(() => undefined).then(async () => {
        if (latestOwner.current !== owner || request.current !== generation) return;
        const before = current.current;
        const fields = WORKSPACE_FIELDS.filter((field) => before.draft.dirty[field]);
        if (!fields.length) return;
        const patch: ProfilePatch = {};
        for (const field of fields) Object.assign(patch, { [field]: before.draft.data[field] });
        let saved = false;
        try { saved = await api.save(activeUserId, patch); } catch { /* preserve dirty draft */ }
        if (latestOwner.current !== owner || request.current !== generation) return;
        const after = current.current;
        const dirty = { ...after.draft.dirty };
        const nextStatuses = { ...after.statuses };
        for (const field of fields) {
          if (JSON.stringify(after.draft.data[field]) !== JSON.stringify(before.draft.data[field])) continue;
          nextStatuses[field] = saved ? 'cloud' : 'error';
          if (saved) delete dirty[field];
        }
        const draft = { data: after.draft.data, dirty };
        publish({ ...after, draft, statuses: nextStatuses, storageFailed: !writeWorkspace(owner, draft) });
      });
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [owner, ready, revision, api]);

  const update = (patch: Partial<WorkspaceData>) => {
    if (!ready || latestOwner.current !== owner || current.current.owner !== owner || current.current.phase !== 'ready') return;
    const before = current.current;
    const data = { ...before.draft.data, ...patch };
    const dirty = { ...before.draft.dirty };
    const nextStatuses = { ...before.statuses };
    for (const field of WORKSPACE_FIELDS) {
      if (!(field in patch)) continue;
      if (user) dirty[field] = true;
      else delete dirty[field];
      nextStatuses[field] = user ? 'saving' : 'local';
    }
    const draft = { data, dirty };
    publish({ ...before, draft, statuses: nextStatuses, storageFailed: !writeWorkspace(owner, draft) });
    setRevision((value) => value + 1);
  };
  const visible = view.owner === owner && ready ? view : blank(owner);
  return {
    owner, phase: visible.phase, data: visible.draft.data, statuses: visible.statuses,
    storageFailed: visible.storageFailed, update,
    retry: () => {
      if (!ready || latestOwner.current !== owner || current.current.owner !== owner) return;
      if (current.current.phase === 'error') setReload((value) => value + 1);
      else {
        const next = { ...current.current, statuses: { ...current.current.statuses } };
        for (const field of WORKSPACE_FIELDS) if (next.draft.dirty[field]) next.statuses[field] = 'saving';
        publish(next);
        setRevision((value) => value + 1);
      }
    },
  };
}
