'use client';

import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export function QuotaLockedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700',
        className,
      )}
    >
      <Lock className="h-3 w-3" />
      Locked by plan
    </span>
  );
}
