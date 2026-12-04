import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TakedealsDisclosureProps {
  className?: string;
  compact?: boolean;
  showCommission?: boolean;
}

export default function TakedealsDisclosure({
  className,
  compact = false,
  showCommission = true,
}: TakedealsDisclosureProps) {
  return (
    <p
      className={cn(
        'flex items-start justify-center gap-1 text-center text-[10px] leading-relaxed text-gray-400',
        compact ? 'mt-2' : 'mt-4 text-xs',
        className,
      )}
    >
      <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
      <span>
        {compact
          ? showCommission
            ? 'You complete this purchase on the merchant\u2019s site. MCOM Mall may earn a commission.'
            : 'You complete this purchase on the merchant\u2019s site.'
          : showCommission
            ? 'MCOM Mall may earn a commission if you make a qualifying purchase through this link. Your purchase is completed with the external merchant and is subject to that merchant\u2019s terms.'
            : 'Your purchase is completed with the external merchant and is subject to that merchant\u2019s terms.'}
      </span>
    </p>
  );
}
