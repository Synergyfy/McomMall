'use client';

import { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useCapability } from './CapabilityProvider';
import {
  CapabilityLimitNotice,
  CapabilityLockedNotice,
} from './CapabilityLockedNotice';
import { CapabilityResourceKey } from '@/service/system/types';

interface RequireCapabilityProps {
  resource: CapabilityResourceKey;
  children: ReactNode;
  /** Also block when the resource is allowed but the limit is reached. */
  checkLimit?: boolean;
  title?: string;
  description?: string;
}

export function RequireCapability({
  resource,
  children,
  checkLimit = false,
  title,
  description,
}: RequireCapabilityProps) {
  const capability = useCapability(resource);

  if (capability.isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Checking your plan…
      </div>
    );
  }

  if (!capability.allowed) {
    return (
      <CapabilityLockedNotice
        resource={resource}
        title={title}
        description={description}
      />
    );
  }

  if (checkLimit && !capability.canCreate) {
    return <CapabilityLimitNotice resource={resource} />;
  }

  return <>{children}</>;
}
