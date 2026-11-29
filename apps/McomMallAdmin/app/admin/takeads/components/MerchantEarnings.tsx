'use client';

import { Badge } from '@/components/ui/badge';
import { TakeadsMerchantCommissionInfo } from '@/service/takeads/types';

interface MerchantEarningsProps {
  commission?: TakeadsMerchantCommissionInfo | null;
  currency?: string | null;
  /** Highlight rates for this market, e.g. GB. */
  preferredCountry?: string;
  title?: string;
}

const formatMoney = (value: number | undefined, currency: string) => {
  if (value === undefined || value === null || Number.isNaN(value)) return null;
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: currency || 'GBP',
      maximumFractionDigits: 4,
    }).format(value);
  } catch {
    return `${currency} ${value}`;
  }
};

const formatPercent = (value: number | undefined) =>
  value === undefined || value === null || Number.isNaN(value)
    ? null
    : `${value}%`;

const formatCommissionValue = (value: number | number[] | undefined) => {
  if (value === undefined) return '—';
  const values = Array.isArray(value) ? value : [value];
  return values.map((item) => formatPercent(item) ?? '—').join(' / ');
};

export default function MerchantEarnings({
  commission,
  currency,
  preferredCountry = 'GB',
  title = 'Earnings estimate',
}: MerchantEarningsProps) {
  const resolvedCurrency = currency || 'GBP';

  if (!commission) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
        TakeAds has not supplied commission or click-rate data for this merchant
        yet. Re-sync merchants to refresh it.
      </div>
    );
  }

  const paymentModels = commission.paymentModels ?? [];
  const cpaRates = commission.commissionRates ?? [];
  const adCampaigns = (commission.adCampaigns ?? []).filter(
    (campaign) => (campaign.rates ?? []).length > 0,
  );

  const averageCommission = formatPercent(commission.averageCommission);
  const basketValue = formatMoney(
    commission.averageBasketValue,
    resolvedCurrency,
  );
  const confirmationTime = commission.averageConfirmationTime;
  const cancellationRate = commission.averageCancellationRate;

  const hasCpa =
    averageCommission !== null ||
    cpaRates.length > 0 ||
    basketValue !== null ||
    commission.minimumCommission !== undefined ||
    commission.maximumCommission !== undefined;

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <div className="flex flex-wrap gap-1.5">
          {paymentModels.length ? (
            paymentModels.map((model) => (
              <Badge key={model} variant="outline" className="rounded-full">
                {model}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-slate-400">Model not supplied</span>
          )}
        </div>
      </div>

      {hasCpa && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Pay per action (CPA)
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {averageCommission !== null && (
              <Metric label="Average commission" value={averageCommission} />
            )}
            {basketValue !== null && (
              <Metric label="Average basket" value={basketValue} />
            )}
            {cpaRates.map((rate, index) => {
              const value =
                [
                  formatPercent(rate.percentageCommission),
                  formatMoney(rate.fixedCommission, resolvedCurrency),
                ]
                  .filter(Boolean)
                  .join(' + ') || '—';
              return (
                <Metric
                  key={`rate-${index}`}
                  label="Commission rate"
                  value={value}
                />
              );
            })}
            <Metric
              label="Min commission"
              value={formatCommissionValue(commission.minimumCommission)}
            />
            <Metric
              label="Max commission"
              value={formatCommissionValue(commission.maximumCommission)}
            />
            {confirmationTime !== undefined && (
              <Metric
                label="Confirmation time"
                value={`${confirmationTime} days`}
              />
            )}
            {cancellationRate !== undefined && (
              <Metric
                label="Cancellation rate"
                value={`${cancellationRate}`}
              />
            )}
          </div>
        </div>
      )}

      {adCampaigns.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Pay per click (CPC)
          </p>
          <div className="space-y-2">
            {adCampaigns.map((campaign, index) => (
              <div
                key={`${campaign.name ?? 'campaign'}-${index}`}
                className="rounded-lg border border-slate-100 bg-slate-50 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">
                    {campaign.name || `Campaign ${index + 1}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(campaign.rates ?? []).map((rate, rateIndex) => (
                      <Badge
                        key={`${rate.countryCode ?? 'geo'}-${rateIndex}`}
                        variant="outline"
                        className={
                          rate.countryCode === preferredCountry
                            ? 'rounded-full border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'rounded-full'
                        }
                      >
                        {rate.countryCode || 'Any'}
                        {rate.clickRate !== undefined
                          ? ` · ${formatMoney(rate.clickRate, resolvedCurrency)}`
                          : ''}
                      </Badge>
                    ))}
                  </div>
                </div>
                {(campaign.activeFrom || campaign.activeTo) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {campaign.activeFrom
                      ? new Date(campaign.activeFrom).toLocaleDateString()
                      : '—'}{' '}
                    →{' '}
                    {campaign.activeTo
                      ? new Date(campaign.activeTo).toLocaleDateString()
                      : '—'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasCpa && !adCampaigns.length && (
        <p className="text-xs text-slate-500">
          TakeAds supplied a merchant record but no usable commission or
          click-rate values.
        </p>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="text-sm font-semibold text-slate-800">{value}</p>
    </div>
  );
}
