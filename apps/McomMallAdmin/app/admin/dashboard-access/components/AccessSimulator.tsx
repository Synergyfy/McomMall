'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { AccessState, Surface } from '@mcommall/dashboard-access';

// Preview shell lives in the mall app and is embedded as an isolated, data-free
// route. The admin app never renders real dashboard pages inside itself.
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useCreatePreviewToken } from '@/service/dashboard-access/hooks';
import type { PreviewTokenResponse } from '@/service/dashboard-access/types';

const MALL_URL = (
  process.env.NEXT_PUBLIC_MALL_APP_URL || 'http://localhost:3003'
).replace(/\/+$/, '');

interface AccessSimulatorProps {
  surface: Surface;
  draft: AccessState[];
}

export function AccessSimulator({ surface, draft }: AccessSimulatorProps) {
  const mallOrigin = useMemo(() => {
    try {
      return new URL(MALL_URL).origin;
    } catch {
      return MALL_URL;
    }
  }, []);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const startedRef = useRef(false);
  const [session, setSession] = useState<PreviewTokenResponse | null>(null);
  const [ready, setReady] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const {
    mutateAsync: mintToken,
    isPending: minting,
    error: mintError,
  } = useCreatePreviewToken();

  const startSession = useCallback(async () => {
    setReady(false);
    try {
      const next = await mintToken();
      setSession(next);
      setIframeKey((key) => key + 1);
    } catch {
      setSession(null);
    }
  }, [mintToken]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void startSession();
  }, [startSession]);

  // Refresh the short-lived preview token before it expires.
  useEffect(() => {
    if (!session) return;
    const delay = Math.max(session.expiresAt - Date.now() - 30_000, 5_000);
    const timer = window.setTimeout(() => {
      void startSession();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [session, startSession]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== mallOrigin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'dashboard-access-preview-ready') {
        setReady(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [mallOrigin]);

  // Push the unsaved draft to the isolated preview shell on every change.
  useEffect(() => {
    if (!ready || !session || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      {
        type: 'dashboard-access-draft',
        surface,
        states: draft,
        viewport,
        requestId: `${Date.now()}`,
      },
      mallOrigin,
    );
  }, [ready, session, surface, draft, viewport, mallOrigin]);

  const handleIframeLoad = () => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'dashboard-access-preview-init' },
      mallOrigin,
    );
  };

  const previewSrc = session
    ? `${MALL_URL}/dashboard-preview#token=${encodeURIComponent(session.token)}`
    : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            Live simulation
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Unsaved draft
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Previewing the {surface} dashboard. Click the menu, or type a URL
            in the preview bar to test direct access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex rounded-lg bg-slate-100 p-0.5"
            role="group"
            aria-label="Preview viewport"
          >
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              aria-pressed={viewport === 'desktop'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                viewport === 'desktop'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              aria-pressed={viewport === 'mobile'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                viewport === 'mobile'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void startSession()}
            disabled={minting}
            className="h-8 gap-1.5 rounded-lg border-slate-200 px-2.5 text-xs"
            title="Reload preview with a fresh session"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', minting && 'animate-spin')}
            />
            Reload
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto bg-slate-100/70 p-3">
        {mintError && !session && !minting ? (
          <div className="flex h-full min-h-[420px] items-center justify-center">
            <div className="max-w-sm rounded-2xl border border-rose-100 bg-white p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-slate-900">
                Could not start the live preview
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                {(mintError as Error)?.message ||
                  'The preview session could not be created.'}
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => void startSession()}
                disabled={minting}
                className="mt-4 bg-orange-500 text-white hover:bg-orange-600"
              >
                Try again
              </Button>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              'relative mx-auto overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-[width] duration-300',
              viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full',
            )}
          >
            {previewSrc ? (
              <iframe
                key={iframeKey}
                ref={iframeRef}
                src={previewSrc}
                title={`Dashboard access simulation — ${surface} view`}
                onLoad={handleIframeLoad}
                sandbox="allow-scripts allow-same-origin allow-forms"
                referrerPolicy="no-referrer"
                className="block w-full border-0 bg-[#f6f6f6]"
                style={{
                  height: 'clamp(560px, calc(100vh - 17rem), 780px)',
                }}
              />
            ) : (
              <div
                className="flex w-full items-center justify-center bg-[#f6f6f6]"
                style={{
                  height: 'clamp(560px, calc(100vh - 17rem), 780px)',
                }}
              >
                <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                  Starting live preview…
                </div>
              </div>
            )}

            {!ready && previewSrc ? (
              <div className="absolute inset-0 flex items-center justify-center bg-[#f6f6f6]/95">
                <div className="flex flex-col items-center gap-2 text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
                  <p className="text-sm font-semibold text-slate-700">
                    Starting live preview…
                  </p>
                  <p className="max-w-xs text-xs leading-5 text-slate-500">
                    Connecting to {MALL_URL}. If this does not load, check that
                    the mall app is running and allows embedding.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
