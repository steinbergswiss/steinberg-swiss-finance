// State store: seed JSON -> localStorage -> React context.
// Every mutation goes through the shared modules in banking.js.
// A "Reset data" control restores the seed and clears the session.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildSeed, SEED_VERSION } from '../data/seed.js';
import { supabase } from './supabase.js';

export const STORAGE_KEY = 'steinberg-state-v1';
export const SESSION_KEY = 'steinberg-session-v1';

function upgradeState(parsed) {
  const seed = buildSeed();
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) return seed;

  // Keep the visitor's data. Only backfill fields/settings that are new.
  const out = { ...seed, ...parsed };
  out.settings = { ...seed.settings, ...(parsed.settings || {}) };
  out.users = parsed.users.map((u) => ({
    ...u,
    currencies:
      Array.isArray(u.currencies) && u.currencies.length
        ? u.currencies
        : seed.users.find((su) => su.id === u.id)?.currencies || [1, 2, 3],
    profilePicture: u.profilePicture || '',
    allowWithdrawal: u.allowWithdrawal === undefined ? 1 : u.allowWithdrawal,
    pin: u.pin || '1234',
    suspendedAt: u.suspendedAt || null,
    cotCode: u.cotCode || 'COT-123456',
    imfCode: u.imfCode || 'IMF-123456',
    swiftCode: u.swiftCode || 'SSFICHZZXXX',
    address: u.address || '',
    countryIso: u.countryIso || 'CH',
    email: u.id === 1 || u.email === 'admin@steinberg.example' ? 'support@steinbergswiss.com' : u.email,
  })).map((u) => {
    const { branchId, ...rest } = u;
    return rest;
  });
  const collections = [
    'transactions',
    'currencies',
    'branches',
    'beneficiaries',
    'cards',
    'tickets',
    'ticketMessages',
    'notices',
    'contactMessages',
    'counter',
  ];
  for (const key of collections) {
    if (out[key] === undefined) out[key] = seed[key];
  }
  out.version = SEED_VERSION;
  return out;
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return upgradeState(JSON.parse(raw));
    }
  } catch {
    /* corrupted storage -> fall back to seed */
  }
  const seed = buildSeed();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    /* storage unavailable (private mode) — app still runs in memory */
  }
  return seed;
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return null;
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [state, setState] = useState(loadInitialState);
  const [session, setSession] = useState(loadSession);
  const [flash, setFlash] = useState(null); // {type, text}

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full / unavailable */
    }
  }, [state]);

  // Shared cloud persistence (Supabase) — one row per record, never a full
  // state overwrite. A stale device can only touch rows it already knows,
  // so accounts created elsewhere can never be erased by an old copy.
  const ROW_KINDS = [
    'users',
    'transactions',
    'beneficiaries',
    'cards',
    'tickets',
    'ticketMessages',
    'notices',
    'contactMessages',
    'currencies',
    'branches',
  ];
  const SINGLE_KINDS = ['settings', 'counter'];

  const stateToRows = (st) => {
    const rows = [];
    for (const kind of ROW_KINDS) {
      for (const row of st[kind] || []) {
        rows.push({ kind, id: String(row.id), data: row });
      }
    }
    for (const kind of SINGLE_KINDS) {
      rows.push({ kind, id: '1', data: st[kind] || {} });
    }
    return rows;
  };

  const rowsToMap = (rows) => {
    const map = new Map();
    for (const r of rows || []) {
      if (!map.has(r.kind)) map.set(r.kind, new Map());
      map.get(r.kind).set(String(r.id), JSON.stringify(r.data));
    }
    return map;
  };

  const rowsToState = (rows) => {
    const seed = buildSeed();
    const state = JSON.parse(JSON.stringify(seed));
    const byKind = {};
    for (const r of rows || []) {
      (byKind[r.kind] = byKind[r.kind] || []).push(r);
    }
    for (const kind of ROW_KINDS) {
      if (byKind[kind]) {
        state[kind] = byKind[kind].map((r) => r.data).sort((a, b) => (a.id < b.id ? -1 : 1));
      }
    }
    for (const kind of SINGLE_KINDS) {
      const row = (byKind[kind] || [])[0];
      if (row) state[kind] = { ...state[kind], ...row.data };
    }
    return state;
  };

  const hydratedRef = useRef(false);
  const lastSyncRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: rows, error } = await supabase.from('app_rows').select('kind,id,data').limit(5000);
        if (cancelled) return;
        if (error) throw error;
        if (rows && rows.length) {
          const merged = rowsToState(rows);
          setState(merged);
          lastSyncRef.current = rowsToMap(rows);
        } else {
          // First run on an empty store: publish the local state as rows.
          const initial = stateToRows(loadInitialState());
          await supabase.from('app_rows').upsert(initial, { onConflict: 'kind,id' });
          lastSyncRef.current = rowsToMap(initial);
        }
      } catch (e) {
        console.error('Cloud hydrate failed:', e);
      }
      if (!cancelled) {
        hydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const t = setTimeout(async () => {
      try {
        const prev = lastSyncRef.current;
        const nextMap = rowsToMap(stateToRows(state));
        const upserts = [];
        const deletesByKind = new Map();

        for (const [kind, ids] of nextMap) {
          const prevIds = prev ? prev.get(kind) : null;
          for (const [id, json] of ids) {
            if (!prevIds || prevIds.get(id) !== json) {
              upserts.push({ kind, id, data: JSON.parse(json) });
            }
          }
        }
        if (prev) {
          for (const [kind, ids] of prev) {
            const nextIds = nextMap.get(kind);
            for (const id of ids.keys()) {
              if (!nextIds || !nextIds.has(id)) {
                if (!deletesByKind.has(kind)) deletesByKind.set(kind, []);
                deletesByKind.get(kind).push(id);
              }
            }
          }
        }

        if (upserts.length) {
          const { error } = await supabase.from('app_rows').upsert(upserts, { onConflict: 'kind,id' });
          if (error) console.error('Cloud save failed:', error);
        }
        for (const [kind, ids] of deletesByKind) {
          const { error } = await supabase.from('app_rows').delete().eq('kind', kind).in('id', ids);
          if (error) console.error('Cloud delete failed:', error);
        }
        lastSyncRef.current = nextMap;
      } catch (e) {
        console.error('Cloud save failed:', e);
      }
    }, 800);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, [session]);

  const notify = useCallback((type, text, duration) => setFlash({ type, text, at: Date.now(), duration }), []);
  const clearFlash = useCallback(() => setFlash(null), []);

  const apply = useCallback((result, fallbackMessage) => {
    if (result && result.ok) {
      setState(result.state);
      notify('success', result.message || fallbackMessage);
      return true;
    }
    if (result && result.errors) notify('error', result.errors.join(' '));
    else if (result) notify('error', result.message || 'Something went wrong.');
    return false;
  }, [notify]);

  const verifyCredentials = useCallback((email, password) => {
    const user = state.users.find(
      (u) => u.email.toLowerCase() === String(email || '').trim().toLowerCase() && u.password === String(password),
    );
    if (!user) return { ok: false, error: 'These credentials do not match our records.' };
    if (user.userType === 'customer' && Number(user.status) !== 1) {
      return {
        ok: false,
        error: user.suspendedAt
          ? 'Your account has been suspended, please contact support.'
          : 'Your account is inactive. Please contact support.',
      };
    }
    return { ok: true, user };
  }, [state.users]);

  const signInWithPin = useCallback((user, pin) => {
    if (String(user.pin || '') !== String(pin || '')) {
      return { ok: false, error: 'The 4-digit passcode is invalid.' };
    }
    setSession({ userId: user.id, role: user.userType, signedInAt: new Date().toISOString() });
    return { ok: true, role: user.userType };
  }, []);

  const signIn = useCallback((email, password) => {
    const user = state.users.find(
      (u) => u.email.toLowerCase() === String(email || '').trim().toLowerCase() && u.password === String(password),
    );
    if (!user) return { ok: false, error: 'These credentials do not match our records.' };
    if (user.userType === 'customer' && Number(user.status) !== 1) {
      return {
        ok: false,
        error: user.suspendedAt
          ? 'Your account has been suspended, please contact support.'
          : 'Your account is inactive. Please contact support.',
      };
    }
    const s = { userId: user.id, role: user.userType, signedInAt: new Date().toISOString() };
    setSession(s);
    return { ok: true, role: user.userType };
  }, [state.users]);

  // Sign in with an already-known user object (used right after registration,
  // where the freshly created user is not yet in the stale state closure).
  const signInAs = useCallback((user) => {
    setSession({ userId: user.id, role: user.userType, signedInAt: new Date().toISOString() });
  }, []);

  const signOut = useCallback(() => {
    setSession(null);
  }, []);

  const resetData = useCallback(() => {
    const seed = buildSeed();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    } catch {
      /* ignore */
    }
    setState(seed);
    setSession(null);
    setFlash(null);
  }, []);

  const currentUser = useMemo(
    () => (session ? state.users.find((u) => u.id === session.userId) || null : null),
    [session, state.users],
  );

  // Poll this user's own record so a suspension applied by the admin is
  // detected on an already-open session within seconds.
  useEffect(() => {
    if (!session) return undefined;
    const timer = setInterval(async () => {
      try {
        const { data } = await supabase
          .from('app_rows')
          .select('data')
          .eq('kind', 'users')
          .eq('id', String(session.userId))
          .maybeSingle();
        if (!data) return;
        setState((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.id === session.userId ? { ...u, ...data.data } : u)),
        }));
      } catch {
        /* ignore */
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [session?.userId]);

  // If this session's account gets suspended (or deactivated), show the
  // alert and sign the user out.
  useEffect(() => {
    if (!session || session.role !== 'customer' || !currentUser) return;
    if (Number(currentUser.status) === 1) return;
    notify(
      'error',
      currentUser.suspendedAt
        ? 'Your account has been suspended, please contact support.'
        : 'Your account is inactive. Please contact support.',
    );
    signOut();
  }, [session, currentUser, notify, signOut]);

  const value = useMemo(
    () => ({
      state,
      session,
      currentUser,
      flash,
      notify,
      clearFlash,
      apply,
      signIn,
      verifyCredentials,
      signInWithPin,
      signInAs,
      signOut,
      resetData,
      // convenience: replace state directly after shared-module operations
      setState,
    }),
    [state, session, currentUser, flash, notify, clearFlash, apply, signIn, signInAs, signOut, resetData],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
