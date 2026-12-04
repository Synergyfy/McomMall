'use client';

import { HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const steps = [
  {
    title: 'TakeDeals sends us a catalogue',
    body: 'TakeDeals is an outside network of shops and discounts. Two API keys connect MCOM Mall to it: one reads the catalogue, and the other reads performance reports. A sync pulls new and changed information into this admin area. The buttons above let you run a sync right away; scheduled syncs also run in the background.',
  },
  {
    title: 'We review the merchants',
    body: 'A merchant is the outside shop that will sell the item. Imported merchants are not trusted automatically. We accept only the shops we are happy to promote, and map them to the right mall category. Rejected, inactive or unaccepted merchants cannot be used for new offers.',
  },
  {
    title: 'We review the coupons',
    body: 'Coupons are handled separately from merchants. An approved, active, unexpired coupon with a code can become an offer. The code and tracking link come from TakeDeals. MCOM does not make up coupon codes.',
  },
  {
    title: 'We build an offer',
    body: 'An offer is the deal card a shopper sees. We can make one from a coupon, a product link, or a whole merchant. For product links, we first resolve the destination into a TakeDeals tracking link and create a subId, which is our own reference number for matching clicks later. Then we add the title, description, image, dates, terms, category, country, currency and commission model.',
  },
  {
    title: 'We choose who can see it',
    body: 'Public deals appear to everyone in Deals, Marketplace and the offer detail pages. Plan-only deals appear only in the signed-in business Marketing dashboard, and only for businesses on the selected plans and tiers. Importing a deal never makes it visible by itself.',
  },
  {
    title: 'We approve it, then publish it',
    body: 'Every new offer starts as Pending and Unpublished. Approval means we have checked the content and the link. Publishing means the switch is on and the deal is allowed to appear. A deal only shows if it is approved, published, not disabled, still active upstream, inside its date range and has a resolved tracking link. We can pause or withdraw it later.',
  },
  {
    title: 'A shopper clicks and visits the merchant',
    body: 'The shopper sees the deal and clicks it. MCOM records the click, then sends the shopper through the TakeDeals tracking link to the merchant website. The purchase and payment happen with that merchant under its own terms. Shoppers never see our tracking URL or subId. MCOM may earn a commission if the purchase qualifies.',
  },
  {
    title: 'Reports close the loop',
    body: 'TakeDeals later reports clicks and actions, such as confirmed sales. A scheduled sync brings those reports into the Reports page. We match them to our own clicks using the subId. Report statuses can be Pending, Confirmed, Canceled or Settled. A click is not a sale, and a pending action is not confirmed money.',
  },
];

const terms = [
  {
    word: 'Offer',
    meaning: 'The deal card we show inside MCOM Mall.',
  },
  {
    word: 'Merchant',
    meaning: 'The outside shop where the shopper finishes the purchase.',
  },
  {
    word: 'Coupon',
    meaning:
      'A discount code supplied by TakeDeals. We only show approved coupons.',
  },
  {
    word: 'Tracking link',
    meaning: 'A special address that records where the click came from.',
  },
  {
    word: 'subId',
    meaning:
      'Our small reference number on the link, used to match MCOM clicks to TakeDeals reports.',
  },
  {
    word: 'Approval vs publication',
    meaning:
      'Approval says the deal is okay. Publication says it is switched on for shoppers.',
  },
  {
    word: 'Public vs plan-only',
    meaning:
      'Public is for everyone. Plan-only is for selected business plans and tiers.',
  },
  {
    word: 'Commission model',
    meaning:
      'How TakeDeals calculates earnings: automatic, CPA (a completed action) or CPC (a click).',
  },
];

export default function TakedealsHowItWorksDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <HelpCircle className="mr-2 h-4 w-4" />
          How it works
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] max-w-5xl overflow-y-auto">
        <DialogHeader className="pr-8 text-left">
          <p className="text-xs font-bold uppercase tracking-wide text-sky-600">
            TakeDeals in plain English
          </p>
          <DialogTitle className="text-xl font-bold text-slate-900">
            How the whole TakeDeals flow works
          </DialogTitle>
          <DialogDescription className="text-slate-600">
            In short: we bring in deals from an outside network, check them, add
            our own presentation, and send shoppers to the merchant through a
            link we can measure.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
          <p className="font-bold text-slate-900">The 30-second version</p>
          <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <li>1. Sync merchants, coupons and reports from TakeDeals.</li>
            <li>2. Review and accept what MCOM is happy to promote.</li>
            <li>3. Turn accepted items into offers with a trackable link.</li>
            <li>4. Approve, publish, then let shoppers click through.</li>
          </ol>
        </div>

        <section className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Step by step
          </h3>
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="flex gap-3 rounded-xl border border-slate-200 p-4"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                {index + 1}
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">{step.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-900">
              Words you will see
            </p>
            <dl className="mt-3 space-y-3">
              {terms.map((term) => (
                <div key={term.word}>
                  <dt className="text-xs font-bold text-slate-800">
                    {term.word}
                  </dt>
                  <dd className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {term.meaning}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-bold">Three rules to remember</p>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>
                No resolved tracking link means no approval and no publishing.
              </li>
              <li>
                Imported does not mean approved. Approved does not mean
                published.
              </li>
              <li>
                The merchant owns the purchase and its terms. MCOM only earns
                when a purchase qualifies.
              </li>
            </ul>
            <p className="mt-4 border-t border-amber-200 pt-3 text-xs text-amber-800">
              MCOM Mall may earn a commission if you make a qualifying purchase
              through this link. Your purchase is completed with the external
              merchant and is subject to that merchant’s terms.
            </p>
          </div>
        </section>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Got it</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
