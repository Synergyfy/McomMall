'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Plan } from '@/app/admin/types/plan';
import { useGetPlans } from '@/service/plans/hook';
import { cn } from '@/lib/utils';

const TIER_LABELS: Record<string, string> = {
  STANDARD: 'Standard',
  PRO: 'Pro',
  PRO_PLUS: 'Pro+',
};

export const formatPlanVariantLabel = (planName: string, tierName?: string) =>
  `${planName} · ${TIER_LABELS[tierName ?? ''] ?? tierName ?? 'Standard'}`;

interface PlanVariantMultiSelectProps {
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

/** Pick a main plan first, then the plan tiers created in /admin/plans. */
export default function PlanVariantMultiSelect({
  value,
  onChange,
  disabled,
}: PlanVariantMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const { data: plans = [], isLoading } = useGetPlans();

  const activePlans = useMemo(
    () => plans.filter((plan: Plan) => plan.isActive),
    [plans],
  );

  const allLabels = useMemo(() => {
    const labels = new Map<string, string>();
    plans.forEach((plan: Plan) =>
      plan.variants?.forEach((variant) =>
        labels.set(
          variant.id,
          formatPlanVariantLabel(plan.name, variant.tierLevel?.name),
        ),
      ),
    );
    return labels;
  }, [plans]);

  const selectedPlan =
    activePlans.find((plan) => plan.id === selectedPlanId) ?? null;

  const planOptions = useMemo(
    () =>
      activePlans.map((plan) => ({
        value: plan.id,
        label: plan.name,
        searchText: plan.name,
        selectedCount: (plan.variants ?? []).filter(
          (variant) => variant.isActive && value.includes(variant.id),
        ).length,
      })),
    [activePlans, value],
  );

  const variantOptions = useMemo(() => {
    if (!selectedPlan) return [];

    return (selectedPlan.variants ?? [])
      .filter((variant) => variant.isActive)
      .map((variant) => {
        const tierName =
          TIER_LABELS[variant.tierLevel?.name ?? ''] ??
          variant.tierLevel?.name ??
          'Standard';

        return {
          value: variant.id,
          label: tierName,
          searchText: `${selectedPlan.name} ${tierName}`,
        };
      });
  }, [selectedPlan]);

  const selectedLabels = value.map(
    (id) => allLabels.get(id) ?? `${id.slice(0, 8)}…`,
  );

  const showPlans = () => {
    setSelectedPlanId(null);
    setSearch('');
  };

  const selectPlan = (planId: string) => {
    setSelectedPlanId(planId);
    setSearch('');
  };

  const toggle = (id: string) => {
    const next = value.includes(id)
      ? value.filter((current) => current !== id)
      : [...value, id];
    onChange(next);
  };

  const removeVariant = (id: string) => {
    onChange(value.filter((current) => current !== id));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <Label>Allowed plan variants</Label>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="About allowed plan variants"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            Choose a plan, then the tiers (Standard, Pro or Pro+) that may see
            this deal, for example Gold · Pro. This is audience targeting only;
            no individual business is selected.
          </TooltipContent>
        </Tooltip>
      </div>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) showPlans();
        }}
      >
        <PopoverAnchor asChild>
          <div
            role="combobox"
            aria-label="Allowed plan variants"
            aria-expanded={open}
            aria-disabled={disabled}
            tabIndex={disabled ? -1 : 0}
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'h-auto min-h-10 w-full shrink cursor-pointer justify-between gap-2 whitespace-normal px-3 py-2 font-normal',
              disabled && 'pointer-events-none opacity-50',
            )}
            onClick={() => {
              if (!disabled) setOpen((current) => !current);
            }}
            onKeyDown={(event) => {
              if (disabled) return;
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setOpen((current) => !current);
              }
            }}
          >
            <span className="flex min-w-0 flex-wrap gap-1 text-left">
              {selectedLabels.length ? (
                value.map((id, index) => (
                  <Badge
                    key={`${id}-${selectedLabels[index]}`}
                    variant="secondary"
                    className="gap-1 pl-1 pr-2 text-xs"
                  >
                    <button
                      type="button"
                      aria-label={`Remove ${selectedLabels[index]}`}
                      title={`Remove ${selectedLabels[index]}`}
                      className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeVariant(id);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <X className="h-3 w-3" />
                    </button>
                    {selectedLabels[index]}
                  </Badge>
                ))
              ) : (
                <span className="text-slate-500">
                  {isLoading ? 'Loading plans…' : 'Select plan variants'}
                </span>
              )}
            </span>
            {isLoading ? (
              <Loader2 className="ml-auto h-4 w-4 shrink-0 animate-spin opacity-50" />
            ) : (
              <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] p-0"
        >
          {selectedPlan && (
            <div className="flex items-center gap-1 border-b px-2 py-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={showPlans}
              >
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                Back
              </Button>
              <span className="truncate text-xs font-medium text-slate-600">
                {selectedPlan.name}
              </span>
            </div>
          )}
          <Command>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={selectedPlan ? 'Search variants…' : 'Search plans…'}
            />
            <CommandList>
              <CommandEmpty>
                {isLoading
                  ? 'Loading plans…'
                  : selectedPlan
                    ? 'No active variants found for this plan.'
                    : 'No active plans found.'}
              </CommandEmpty>
              {selectedPlan ? (
                <CommandGroup heading="Variants">
                  {variantOptions.map((option) => (
                    <CommandItem
                      key={option.value}
                      value={option.searchText}
                      onSelect={() => toggle(option.value)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          value.includes(option.value)
                            ? 'opacity-100'
                            : 'opacity-0',
                        )}
                      />
                      <span className="truncate">{option.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : (
                <CommandGroup heading="Plans">
                  {planOptions.map((option) => (
                    <CommandItem
                      key={option.value}
                      value={option.searchText}
                      onSelect={() => selectPlan(option.value)}
                    >
                      <span className="truncate">{option.label}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                        {option.selectedCount > 0 && (
                          <span>{option.selectedCount} selected</span>
                        )}
                        <ChevronRight className="h-4 w-4 opacity-50" />
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <p className="text-xs text-slate-500">
        {value.length
          ? `${value.length} plan variant${value.length === 1 ? '' : 's'} selected. Only these businesses will see the deal.`
          : 'Choose a plan and at least one variant when the audience is plan-only.'}
      </p>
    </div>
  );
}
