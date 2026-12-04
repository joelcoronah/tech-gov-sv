'use client';

import { useSyncExternalStore } from 'react';
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  subscribeSession,
  type SessionUser,
} from './session';

export function useSession(): SessionUser | null | undefined {
  return useSyncExternalStore(
    subscribeSession,
    getSessionSnapshot,
    getServerSessionSnapshot,
  );
}
