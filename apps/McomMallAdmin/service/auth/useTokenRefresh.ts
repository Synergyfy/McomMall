'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { usePathname } from 'next/navigation';
import { getAccessToken, getRefreshToken } from '@/lib/auth-cookies';
import {
  clearActivity,
  getLastActivity,
  markActivity,
  redirectToLogin,
} from '@/lib/auth-session';
import {
  ACTIVITY_THROTTLE_MS,
  REFRESH_AHEAD_MS,
  SESSION_CHECK_INTERVAL_MS,
  getTokenRemainingMs,
  isProtectedPath,
  isSessionIdle,
  isTokenExpired,
} from '@/lib/session';
import { refreshAccessToken } from '../api';
import { AppDispatch } from '../store/store';
import { logout } from '../store/authSlice';

type CheckTrigger = 'mount' | 'timer' | 'activity' | 'visibility';

const ACTIVITY_EVENTS = [
  'pointerdown',
  'mousedown',
  'keydown',
  'touchstart',
  'scroll',
] as const;

/**
 * Keeps the admin session alive only while the admin is working.
 *
 * - Active admins get their access token refreshed shortly before it expires.
 * - Idle admins stop refreshing, the token lapses and the next interaction
 *   sends them back to the sign-in page.
 */
export const useTokenRefresh = () => {
  const dispatch: AppDispatch = useDispatch();
  const pathname = usePathname();
  const refreshPromiseRef = useRef<Promise<boolean> | null>(null);
  const lastActivityWrite = useRef(0);

  const expireSession = useCallback(() => {
    dispatch(logout());
    clearActivity();
    redirectToLogin();
  }, [dispatch]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    // Share an in-flight refresh so concurrent checks cannot race each other.
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const promise = (async () => {
      const token = await refreshAccessToken();
      return token !== null;
    })().finally(() => {
      refreshPromiseRef.current = null;
    });

    refreshPromiseRef.current = promise;
    return promise;
  }, []);

  const checkSession = useCallback(
    async (trigger: CheckTrigger) => {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();
      const lastActivity = getLastActivity();

      if (!refreshToken) {
        // Nothing to revive the session with. Only act on protected routes so
        // the public sign-in page is never redirected onto itself.
        if (isProtectedPath(window.location.pathname)) {
          expireSession();
        }
        return;
      }

      // The admin has been away past the idle window: end the session rather
      // than silently extending it. They will land on the sign-in page on
      // their next interaction (or immediately, if they reload/return).
      if (isSessionIdle(lastActivity)) {
        expireSession();
        return;
      }

      // A real interaction (not the background timer) keeps the session
      // active, even if the access token needs refreshing first.
      if (trigger !== 'timer') {
        markActivity();
        lastActivityWrite.current = Date.now();
      }

      if (!accessToken || isTokenExpired(accessToken)) {
        const refreshed = await refreshSession();
        if (!refreshed) expireSession();
        return;
      }

      const remainingMs = getTokenRemainingMs(accessToken);
      if (remainingMs !== null && remainingMs <= REFRESH_AHEAD_MS) {
        const refreshed = await refreshSession();
        if (!refreshed) expireSession();
      }
    },
    [expireSession, refreshSession]
  );

  // Activity listeners: throttled so we do not write a cookie on every event.
  useEffect(() => {
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityWrite.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityWrite.current = now;
      void checkSession('activity');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      lastActivityWrite.current = Date.now();
      void checkSession('visibility');
    };

    const listenerOptions: AddEventListenerOptions = {
      capture: true,
      passive: true,
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, listenerOptions);
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity, listenerOptions);
      }
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [checkSession]);

  // Evaluate on mount and whenever the route changes (covers client-side
  // navigations that do not go through the edge proxy), then periodically so
  // tokens are refreshed before they expire.
  useEffect(() => {
    void checkSession('mount');

    const intervalId = window.setInterval(() => {
      void checkSession('timer');
    }, SESSION_CHECK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [checkSession, pathname]);
};
