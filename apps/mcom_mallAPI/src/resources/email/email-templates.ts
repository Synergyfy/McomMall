/**
 * Self-contained HTML email templates.
 *
 * Every template uses the shared layout below so all MCOM Mall emails look
 * consistent in Gmail, Outlook, Apple Mail and mobile clients. Styles are
 * inlined because email clients strip <style> blocks aggressively.
 */

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMoney(value: unknown, currency = 'GBP'): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '';
  const symbol = currency === 'GBP' || !currency ? '£' : `${currency} `;
  return `${symbol}${numeric.toFixed(2)}`;
}

export function renderEmailLayout(options: {
  preheader?: string;
  title: string;
  subtitle?: string;
  accent?: string;
  content: string;
  year?: number;
}): string {
  const accent = options.accent || '#f97316';
  const year = options.year ?? new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c140d;">
  ${
    options.preheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(options.preheader)}</div>`
      : ''
  }
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f1ec;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 18px 50px rgba(28,20,13,0.10);">
          <tr>
            <td style="background-color:${accent};background:linear-gradient(135deg,${accent} 0%,#7c2d12 100%);padding:36px 32px;text-align:center;">
              <div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.78);font-weight:700;">MCOM MALL</div>
              <h1 style="margin:10px 0 0;font-size:28px;line-height:1.2;color:#ffffff;font-weight:800;">${escapeHtml(options.title)}</h1>
              ${
                options.subtitle
                  ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:rgba(255,255,255,0.88);">${escapeHtml(options.subtitle)}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px;">
              ${options.content}
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px;background-color:#faf8f5;border-top:1px solid #eee6dc;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#8a7a6c;">Need help? Reply to this email or visit your MCOM Mall dashboard.</p>
              <p style="margin:0;font-size:11px;color:#b0a397;">&copy; ${year} MCOM Mall. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function emailButton(label: string, url: string, color = '#f97316'): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background-color:${color};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:12px;">${escapeHtml(label)}</a>`;
}

export function codeBox(code: string, label = 'Your code'): string {
  return `<div style="margin:24px 0;padding:22px 16px;border:2px dashed #f97316;border-radius:16px;background-color:#fff7ed;text-align:center;">
    <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#c2410c;font-weight:800;margin-bottom:8px;">${escapeHtml(label)}</div>
    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:28px;letter-spacing:5px;font-weight:800;color:#1c140d;">${escapeHtml(code)}</div>
  </div>`;
}

export function infoPanel(html: string, background = '#fff7ed', border = '#fed7aa'): string {
  return `<div style="margin:20px 0;padding:18px 20px;background-color:${background};border:1px solid ${border};border-radius:14px;">${html}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Gift card delivery                                                         */
/* -------------------------------------------------------------------------- */

export function giftCardEmailHtml(context: {
  recipientName?: string;
  senderName?: string;
  businessName?: string;
  amount: number;
  currency?: string;
  code: string;
  personalMessage?: string;
  expiryDate?: string | Date | null;
  viewUrl?: string;
  customHtml?: string | null;
}): string {
  const amount = formatMoney(context.amount, context.currency || 'GBP');
  const sender = context.senderName || context.businessName || 'MCOM Mall';
  const expiry = context.expiryDate
    ? new Date(context.expiryDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const howToUse = infoPanel(
    `<div style="font-size:14px;line-height:1.7;color:#3f3329;">
      <strong>How to use it</strong>
      <ol style="margin:8px 0 0;padding-left:20px;">
        <li>Sign in to MCOM Mall (or create an account with this email address).</li>
        <li>Open <strong>Dashboard → History → Gift Cards</strong>.</li>
        <li>Reveal the code with the eye button and use it at checkout.</li>
      </ol>
      ${expiry ? `<p style="margin:12px 0 0;color:#8a7a6c;">Valid until <strong>${escapeHtml(expiry)}</strong>.</p>` : ''}
    </div>`,
    '#f8fafc',
    '#e2e8f0',
  );

  let content = '';

  if (context.customHtml) {
    const custom = context.customHtml
      .replace(/GEN_GIFT_CARD_CODE/g, escapeHtml(context.code))
      .replace(/href="#"/g, `href="${escapeHtml(context.viewUrl || '#')}"`);
    // Current purchase-flow HTML is the complete email body (greeting, card,
    // recipient/sender details, personal message and CTA). Older stored HTML
    // only contained the card block, so keep wrapping it with the intro.
    const isCurrentCustomHtml = context.customHtml.includes(
      'data-gift-card-email="true"',
    );

    if (!isCurrentCustomHtml) {
      content += `
        <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
          context.recipientName || 'there',
        )},</p>
        <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
          <strong>${escapeHtml(sender)}</strong> has sent you a gift card${
            context.businessName ? ` from <strong>${escapeHtml(context.businessName)}</strong>` : ''
          }.
        </p>`;
    }

    content += `<div style="margin:18px 0;">${custom}</div>`;

    if (!context.customHtml.includes('GEN_GIFT_CARD_CODE')) {
      content += codeBox(context.code, 'Gift card code');
    }

    if (!isCurrentCustomHtml && context.personalMessage) {
      content += infoPanel(
        `<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#c2410c;font-weight:800;margin-bottom:8px;">Personal message</div>
         <div style="font-size:15px;line-height:1.7;color:#3f3329;font-style:italic;">&ldquo;${escapeHtml(
           context.personalMessage,
         )}&rdquo;</div>
         <div style="margin-top:10px;font-size:12px;color:#8a7a6c;">— ${escapeHtml(sender)}</div>`,
      );
    }

    content += howToUse;
  } else {
    content = `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.recipientName || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        <strong>${escapeHtml(sender)}</strong> has sent you a gift card${
          context.businessName ? ` from <strong>${escapeHtml(context.businessName)}</strong>` : ''
        }.
      </p>
      <div style="margin:24px 0;padding:28px 24px;border-radius:20px;background-color:#1c140d;background:linear-gradient(135deg,#1c140d 0%,#7c2d12 100%);text-align:center;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.65);font-weight:700;">Gift Card Value</div>
        <div style="margin-top:8px;font-size:40px;font-weight:800;color:#fbbf24;">${escapeHtml(amount)}</div>
        <div style="margin-top:8px;font-size:13px;color:rgba(255,255,255,0.75);">${escapeHtml(
          context.businessName || 'MCOM Mall',
        )}</div>
      </div>
      ${codeBox(context.code, 'Gift card code')}`;

    if (context.personalMessage) {
      content += infoPanel(
        `<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#c2410c;font-weight:800;margin-bottom:8px;">Personal message</div>
         <div style="font-size:15px;line-height:1.7;color:#3f3329;font-style:italic;">&ldquo;${escapeHtml(
           context.personalMessage,
         )}&rdquo;</div>
         <div style="margin-top:10px;font-size:12px;color:#8a7a6c;">— ${escapeHtml(sender)}</div>`,
      );
    }

    content += `
      ${howToUse}
      ${
        context.viewUrl
          ? `<div style="margin-top:26px;text-align:center;">${emailButton('Open my gift card', context.viewUrl)}</div>`
          : ''
      }`;
  }

  return renderEmailLayout({
    preheader: `${sender} sent you a ${amount} gift card`,
    title: 'You received a gift card 🎁',
    subtitle: `${amount} from ${sender}`,
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Voucher delivery                                                           */
/* -------------------------------------------------------------------------- */

export function voucherEmailHtml(context: {
  recipientName?: string;
  senderName?: string;
  businessName?: string;
  voucherName?: string;
  amount: number;
  currency?: string;
  code: string;
  personalMessage?: string;
  expiryDate?: string | Date | null;
  viewUrl?: string;
}): string {
  const amount = formatMoney(context.amount, context.currency || 'GBP');
  const sender = context.senderName || context.businessName || 'MCOM Mall';
  const voucherName = context.voucherName || 'voucher';
  const expiry = context.expiryDate
    ? new Date(context.expiryDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  let content = `
    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
      context.recipientName || 'there',
    )},</p>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
      <strong>${escapeHtml(sender)}</strong> has sent you a <strong>${escapeHtml(
        voucherName,
      )}</strong>${context.businessName ? ` from <strong>${escapeHtml(context.businessName)}</strong>` : ''}.
    </p>
    <div style="margin:24px 0;padding:28px 24px;border-radius:20px;background-color:#7f1d1d;background:linear-gradient(135deg,#7f1d1d 0%,#1c140d 100%);text-align:center;color:#ffffff;">
      <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.65);font-weight:700;">Voucher Value</div>
      <div style="margin-top:8px;font-size:40px;font-weight:800;color:#fca5a5;">${escapeHtml(amount)}</div>
      <div style="margin-top:8px;font-size:13px;color:rgba(255,255,255,0.75);">${escapeHtml(
        context.voucherName || context.businessName || 'MCOM Mall',
      )}</div>
    </div>
    ${codeBox(context.code, 'Voucher code')}`;

  if (context.personalMessage) {
    content += infoPanel(
      `<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b91c1c;font-weight:800;margin-bottom:8px;">Personal message</div>
       <div style="font-size:15px;line-height:1.7;color:#3f3329;font-style:italic;">&ldquo;${escapeHtml(
         context.personalMessage,
       )}&rdquo;</div>
       <div style="margin-top:10px;font-size:12px;color:#8a7a6c;">— ${escapeHtml(sender)}</div>`,
    );
  }

  content += `
    ${infoPanel(
      `<div style="font-size:14px;line-height:1.7;color:#3f3329;">
        <strong>How to use it</strong>
        <ol style="margin:8px 0 0;padding-left:20px;">
          <li>Sign in to MCOM Mall (or create an account with this email address).</li>
          <li>Open <strong>Dashboard → History → My Vouchers</strong>.</li>
          <li>Reveal the code with the eye button and apply it at checkout.</li>
        </ol>
        ${expiry ? `<p style="margin:12px 0 0;color:#8a7a6c;">Valid until <strong>${escapeHtml(expiry)}</strong>.</p>` : ''}
      </div>`,
      '#f8fafc',
      '#e2e8f0',
    )}
    ${
      context.viewUrl
        ? `<div style="margin-top:26px;text-align:center;">${emailButton('Open my voucher', context.viewUrl, '#dc2626')}</div>`
        : ''
    }`;

  return renderEmailLayout({
    preheader: `${sender} sent you a ${amount} voucher`,
    title: 'You received a voucher',
    subtitle: `${amount} from ${sender}`,
    accent: '#dc2626',
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Share invite                                                               */
/* -------------------------------------------------------------------------- */

export function instrumentShareInviteHtml(context: {
  inviterName?: string;
  inviterEmail?: string;
  instrumentType: 'gift card' | 'voucher';
  instrumentName?: string;
  businessName?: string;
  acceptUrl: string;
}): string {
  const inviter = context.inviterName?.trim() || context.inviterEmail || 'A friend';
  const label = context.instrumentType;
  const title = context.instrumentName ? `"${context.instrumentName}"` : label;
  const business = context.businessName ? ` from ${context.businessName}` : '';
  const historyLabel = label === 'gift card' ? 'Gift Cards' : 'My Vouchers';

  const content = `
    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi there,</p>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
      <strong>${escapeHtml(inviter)}</strong> invited you to share their ${escapeHtml(
        label,
      )} <strong>${escapeHtml(title)}</strong>${escapeHtml(business)} on MCOM Mall.
    </p>
    ${infoPanel(
      `<div style="font-size:14px;line-height:1.7;color:#3f3329;">
        <strong>How to accept and use it</strong>
        <ol style="margin:10px 0 0;padding-left:20px;">
          <li>Sign in to MCOM Mall. If you don't have an account yet, create one using <strong>this email address</strong> — the invitation will be linked to your account automatically.</li>
          <li>Go to <strong>Dashboard → History → ${escapeHtml(historyLabel)}</strong>.</li>
          <li>Find the invitation and tap <strong>Accept</strong>. For your protection you cannot spend from it until you accept.</li>
          <li>Once accepted, reveal the code with the eye button and use it at checkout.</li>
        </ol>
        <p style="margin:12px 0 0;color:#8a7a6c;">${escapeHtml(
          inviter,
        )} stays in control of the ${escapeHtml(label)} and can revoke access at any time.</p>
      </div>`,
    )}
    <div style="margin-top:26px;text-align:center;">
      ${emailButton('Review & accept invitation', context.acceptUrl)}
    </div>
    <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#8a7a6c;text-align:center;">
      If you weren't expecting this invitation, you can safely ignore this email.
    </p>`;

  return renderEmailLayout({
    preheader: `${inviter} invited you to share a ${label}`,
    title: `You've been invited to share a ${label}`,
    subtitle: `${inviter} · ${title}`,
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Code reveal OTP                                                            */
/* -------------------------------------------------------------------------- */

export function codeRevealOtpHtml(context: {
  name?: string;
  otp: string;
  expiresInMinutes: number;
  instrumentLabel?: string;
}): string {
  const label = context.instrumentLabel || 'gift card or voucher';
  const content = `
    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
      context.name || 'there',
    )},</p>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
      Use the one-time code below to reveal your <strong>${escapeHtml(
        label,
      )}</strong> code. For your security we never show the full code until you verify it's you.
    </p>
    <div style="margin:24px 0;padding:24px 16px;border-radius:18px;background-color:#1c140d;text-align:center;">
      <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.6);font-weight:700;margin-bottom:10px;">Verification code</div>
      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:38px;letter-spacing:10px;font-weight:800;color:#fbbf24;">${escapeHtml(
        context.otp,
      )}</div>
      <div style="margin-top:10px;font-size:12px;color:rgba(255,255,255,0.65);">Expires in ${Number(
        context.expiresInMinutes,
      )} minutes</div>
    </div>
    ${infoPanel(
      `<p style="margin:0;font-size:13px;line-height:1.7;color:#3f3329;">
        Never share this code with anyone. MCOM Mall staff will never ask you for it. If you didn't request this, you can ignore this email and your code will stay hidden.
      </p>`,
      '#fef2f2',
      '#fecaca',
    )}`;

  return renderEmailLayout({
    preheader: `Your verification code is ${context.otp}`,
    title: 'Verify it’s you',
    subtitle: 'One-time code to reveal your instrument code',
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Checkout authorization OTP (sent to the instrument owner)                  */
/* -------------------------------------------------------------------------- */

export function instrumentUseOtpHtml(context: {
  name?: string;
  otp: string;
  expiresInMinutes: number;
  instrumentLabel?: string;
  requesterName?: string;
  requesterEmail?: string;
}): string {
  const label = context.instrumentLabel || 'gift card or voucher';
  const requester =
    context.requesterName && context.requesterEmail
      ? `<strong>${escapeHtml(context.requesterName)}</strong> (${escapeHtml(
          context.requesterEmail,
        )})`
      : context.requesterEmail
        ? `<strong>${escapeHtml(context.requesterEmail)}</strong>`
        : 'Someone';
  const content = `
    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
      context.name || 'there',
    )},</p>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
      ${requester} is trying to use your <strong>${escapeHtml(
        label,
      )}</strong> at checkout. If you authorised this, share the one-time code below with them so they can continue.
    </p>
    <div style="margin:24px 0;padding:24px 16px;border-radius:18px;background-color:#1c140d;text-align:center;">
      <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.6);font-weight:700;margin-bottom:10px;">Authorisation code</div>
      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:38px;letter-spacing:10px;font-weight:800;color:#fbbf24;">${escapeHtml(
        context.otp,
      )}</div>
      <div style="margin-top:10px;font-size:12px;color:rgba(255,255,255,0.65);">Expires in ${Number(
        context.expiresInMinutes,
      )} minutes</div>
    </div>
    ${infoPanel(
      `<p style="margin:0;font-size:13px;line-height:1.7;color:#3f3329;">
        Never share this code unless you trust the person asking. If you did not authorise this attempt, ignore this email — no balance can be used without this code.
      </p>`,
      '#fef2f2',
      '#fecaca',
    )}`;

  return renderEmailLayout({
    preheader: `Your authorisation code is ${context.otp}`,
    title: 'Authorise this checkout',
    subtitle: 'One-time code to let someone use your gift card or voucher',
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Order invoice + payment receipt                                            */
/* -------------------------------------------------------------------------- */

export interface OrderReceiptItem {
  title: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  variantSummary?: string | null;
}

export interface OrderReceiptContext {
  customerName?: string;
  customerEmail?: string;
  orderId: string;
  invoiceNumber: string;
  orderDate: string | Date;
  status: string;
  currency?: string;
  items: OrderReceiptItem[];
  serviceBookings?: Array<{
    name: string;
    startTime?: string | Date | null;
    endTime?: string | Date | null;
    amount: number;
  }>;
  giftCardPurchases?: Array<{ label: string; amount: number }>;
  subtotal: number;
  discounts: Array<{ label: string; amount: number }>;
  shippingFee?: number;
  totalPaid: number;
  payment: {
    method: string;
    status?: string | null;
    reference?: string | null;
    mcomChargeId?: string | null;
    amount: number;
    currency?: string;
    date?: string | Date | null;
  };
  shippingAddress?: {
    recipientName?: string;
    addressLine1?: string;
    addressLine2?: string | null;
    city?: string;
    state?: string;
    postalCode?: string | null;
    country?: string;
    phoneNumber?: string;
  } | null;
  viewOrderUrl?: string;
}

function formatReceiptDate(value?: string | Date | null): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function orderReceiptEmailHtml(context: OrderReceiptContext): string {
  const currency = context.currency || 'GBP';
  const paymentCurrency = context.payment.currency || currency;
  const orderDate = formatReceiptDate(context.orderDate);
  const paymentDate = formatReceiptDate(context.payment.date || context.orderDate);

  const lineRow = (
    title: string,
    detail: string,
    quantity: number | null,
    unitPrice: number | null,
    amount: number,
  ) => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #eee6dc;font-size:14px;line-height:1.5;color:#1c140d;">
        <strong>${escapeHtml(title)}</strong>
        ${detail ? `<div style="margin-top:2px;font-size:12px;color:#8a7a6c;">${escapeHtml(detail)}</div>` : ''}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #eee6dc;font-size:13px;color:#3f3329;text-align:center;white-space:nowrap;">${
        quantity === null ? '' : escapeHtml(quantity)
      }</td>
      <td style="padding:10px 8px;border-bottom:1px solid #eee6dc;font-size:13px;color:#3f3329;text-align:right;white-space:nowrap;">${
        unitPrice === null ? '' : escapeHtml(formatMoney(unitPrice, currency))
      }</td>
      <td style="padding:10px 8px;border-bottom:1px solid #eee6dc;font-size:13px;font-weight:700;color:#1c140d;text-align:right;white-space:nowrap;">${escapeHtml(
        formatMoney(amount, currency),
      )}</td>
    </tr>`;

  const itemRows = context.items
    .map((item) =>
      lineRow(
        item.title,
        item.variantSummary || '',
        item.quantity,
        item.unitPrice,
        item.lineTotal,
      ),
    )
    .join('');
  const serviceRows = (context.serviceBookings ?? [])
    .map((booking) => {
      const start = formatReceiptDate(booking.startTime);
      const end = formatReceiptDate(booking.endTime);
      const detail = [start, end].filter(Boolean).join(' – ');
      return lineRow(booking.name, detail, 1, booking.amount, booking.amount);
    })
    .join('');
  const giftCardRows = (context.giftCardPurchases ?? [])
    .map((card) => lineRow(card.label, 'Gift card purchase', 1, card.amount, card.amount))
    .join('');
  const hasLineItems = Boolean(itemRows || serviceRows || giftCardRows);

  const discountRows = context.discounts
    .filter((discount) => Number(discount.amount) > 0)
    .map(
      (discount) => `
        <tr>
          <td style="padding:6px 8px;font-size:13px;color:#8a7a6c;">${escapeHtml(
            discount.label,
          )}</td>
          <td style="padding:6px 8px;font-size:13px;color:#15803d;text-align:right;white-space:nowrap;">−${escapeHtml(
            formatMoney(discount.amount, currency),
          )}</td>
        </tr>`,
    )
    .join('');

  const summaryRow = (label: string, value: string, strong = false) => `
    <tr>
      <td style="padding:6px 8px;font-size:${strong ? '15px' : '13px'};font-weight:${strong ? '800' : '400'};color:${strong ? '#1c140d' : '#8a7a6c'};">${escapeHtml(
        label,
      )}</td>
      <td style="padding:6px 8px;font-size:${strong ? '15px' : '13px'};font-weight:${strong ? '800' : '400'};color:#1c140d;text-align:right;white-space:nowrap;">${escapeHtml(
        value,
      )}</td>
    </tr>`;

  const invoiceContent = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;font-size:13px;color:#3f3329;">
      <tr>
        <td style="padding:0 0 4px;"><span style="color:#8a7a6c;">Invoice number</span><br/><strong>${escapeHtml(
          context.invoiceNumber,
        )}</strong></td>
        <td style="padding:0 0 4px;text-align:right;"><span style="color:#8a7a6c;">Order date</span><br/><strong>${escapeHtml(
          orderDate,
        )}</strong></td>
      </tr>
      <tr>
        <td style="padding:4px 0 0;"><span style="color:#8a7a6c;">Order ID</span><br/><span style="font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:12px;">${escapeHtml(
          context.orderId,
        )}</span></td>
        <td style="padding:4px 0 0;text-align:right;"><span style="color:#8a7a6c;">Status</span><br/><strong style="text-transform:uppercase;font-size:12px;letter-spacing:1px;">${escapeHtml(
          context.status,
        )}</strong></td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin:0 0 18px;">
      <tr>
        <th align="left" style="padding:8px 8px;border-bottom:2px solid #1c140d;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a7a6c;">Item</th>
        <th align="center" style="padding:8px 8px;border-bottom:2px solid #1c140d;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a7a6c;">Qty</th>
        <th align="right" style="padding:8px 8px;border-bottom:2px solid #1c140d;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a7a6c;">Unit</th>
        <th align="right" style="padding:8px 8px;border-bottom:2px solid #1c140d;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a7a6c;">Amount</th>
      </tr>
      ${
        hasLineItems
          ? `${itemRows}${serviceRows}${giftCardRows}`
          : `<tr><td colspan="4" style="padding:14px 8px;font-size:13px;color:#8a7a6c;text-align:center;">No line items recorded for this order.</td></tr>`
      }
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin:0 0 18px;">
      ${summaryRow('Items subtotal', formatMoney(context.subtotal, currency))}
      ${discountRows}
      ${
        Number(context.shippingFee || 0) > 0
          ? summaryRow('Shipping', formatMoney(context.shippingFee, currency))
          : ''
      }
      ${summaryRow('Total paid', formatMoney(context.totalPaid, currency), true)}
    </table>
  `;

  const paymentContent = `
    ${infoPanel(
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13px;color:#3f3329;">
        <tr>
          <td style="padding:3px 0;color:#8a7a6c;">Amount paid</td>
          <td style="padding:3px 0;text-align:right;font-size:18px;font-weight:800;color:#1c140d;">${escapeHtml(
            formatMoney(context.payment.amount, paymentCurrency),
          )}</td>
        </tr>
        <tr>
          <td style="padding:3px 0;color:#8a7a6c;">Payment method</td>
          <td style="padding:3px 0;text-align:right;font-weight:700;">${escapeHtml(
            context.payment.method,
          )}</td>
        </tr>
        <tr>
          <td style="padding:3px 0;color:#8a7a6c;">Payment status</td>
          <td style="padding:3px 0;text-align:right;font-weight:700;text-transform:capitalize;">${escapeHtml(
            context.payment.status || 'paid',
          )}</td>
        </tr>
        ${
          context.payment.reference
            ? `<tr><td style="padding:3px 0;color:#8a7a6c;">Transaction reference</td><td style="padding:3px 0;text-align:right;font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:11px;">${escapeHtml(
                context.payment.reference,
              )}</td></tr>`
            : ''
        }
        ${
          context.payment.mcomChargeId
            ? `<tr><td style="padding:3px 0;color:#8a7a6c;">Payment charge ID</td><td style="padding:3px 0;text-align:right;font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:11px;">${escapeHtml(
                context.payment.mcomChargeId,
              )}</td></tr>`
            : ''
        }
        <tr>
          <td style="padding:3px 0;color:#8a7a6c;">Paid on</td>
          <td style="padding:3px 0;text-align:right;">${escapeHtml(paymentDate)}</td>
        </tr>
      </table>`,
      '#f8fafc',
      '#e2e8f0',
    )}
  `;

  const address = context.shippingAddress;
  const shippingContent = address
    ? infoPanel(
        `<div style="font-size:13px;line-height:1.7;color:#3f3329;">
          <strong>Shipping address</strong><br/>
          ${escapeHtml(address.recipientName || context.customerName || '')}<br/>
          ${escapeHtml(address.addressLine1 || '')}${
            address.addressLine2 ? `<br/>${escapeHtml(address.addressLine2)}` : ''
          }<br/>
          ${escapeHtml(
            [address.city, address.state, address.postalCode]
              .filter(Boolean)
              .join(', '),
          )}<br/>
          ${escapeHtml(address.country || '')}
          ${address.phoneNumber ? `<br/>${escapeHtml(address.phoneNumber)}` : ''}
        </div>`,
        '#fff7ed',
        '#fed7aa',
      )
    : '';

  const content = `
    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
      context.customerName || 'there',
    )},</p>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
      Thank you for your order. Below is your invoice and receipt with everything you bought and how it was paid.
    </p>

    <h2 style="margin:24px 0 10px;font-size:15px;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">Invoice</h2>
    ${invoiceContent}

    <h2 style="margin:24px 0 10px;font-size:15px;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">Receipt</h2>
    ${paymentContent}
    ${shippingContent}

    ${
      context.viewOrderUrl
        ? `<div style="margin-top:24px;text-align:center;">${emailButton(
            'View your orders',
            context.viewOrderUrl,
          )}</div>`
        : ''
    }
  `;

  return renderEmailLayout({
    preheader: `Your MCOM Mall invoice and receipt for order ${context.invoiceNumber}`,
    title: 'Your order invoice & receipt',
    subtitle: 'What you bought and how you paid',
    content,
  });
}

/* -------------------------------------------------------------------------- */
/* Legacy emails (now rendered through the same layout + Resend)              */
/* -------------------------------------------------------------------------- */

export function welcomeEmailHtml(context: { name?: string }): string {
  return renderEmailLayout({
    preheader: 'Welcome to MCOM Mall',
    title: 'Welcome to MCOM Mall!',
    subtitle: 'Your marketplace, rewards and local high street in one place',
    content: `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.name || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        Welcome to MCOM Mall! We're excited to have you on board. You can now shop local businesses, earn rewards and redeem them for exciting offers.
      </p>
      ${infoPanel(
        `<p style="margin:0;font-size:14px;line-height:1.7;color:#3f3329;">Explore gift cards, vouchers and deals from businesses in your community.</p>`,
      )}
      <p style="margin:20px 0 0;font-size:15px;line-height:1.7;color:#3f3329;">Thanks,<br/><strong>The MCOM Mall Team</strong></p>`,
  });
}

export function partnershipRequestEmailHtml(context: {
  receiverName?: string;
  senderName?: string;
  senderEmail?: string;
  senderInitials?: string;
  isItemRequest?: boolean;
  baseItemName?: string;
  plusItemName?: string;
  actionUrl?: string;
  year?: number;
}): string {
  const subject = context.isItemRequest
    ? `Proposal: Connect ${context.baseItemName} + ${context.plusItemName}`
    : `New Partnership Request from ${context.senderName}`;
  return renderEmailLayout({
    preheader: subject,
    title: context.isItemRequest ? 'New partnership proposal' : 'New partnership request',
    subtitle: `From ${context.senderName || 'a MCOM Mall member'}`,
    year: context.year,
    content: `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.receiverName || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        <strong>${escapeHtml(context.senderName || 'A member')}</strong>${
          context.senderEmail ? ` (${escapeHtml(context.senderEmail)})` : ''
        } would like to connect with you on MCOM Mall${
          context.isItemRequest
            ? ` for <strong>${escapeHtml(context.baseItemName)}</strong> + <strong>${escapeHtml(
                context.plusItemName,
              )}</strong>.`
            : '.'
        }
      </p>
      ${
        context.actionUrl
          ? `<div style="margin-top:24px;text-align:center;">${emailButton('Review request', context.actionUrl)}</div>`
          : ''
      }`,
  });
}

export function bookingNotificationEmailHtml(context: {
  receiverName?: string;
  isOwner?: boolean;
  serviceName?: string;
  bookingId?: string;
  date?: string;
  time?: string;
  address?: string;
  phone?: string;
  guests?: number | string;
  staff?: number | string;
  totalAmount?: string;
  isPaid?: boolean;
  status?: string;
  problemDescription?: string;
  year?: number;
}): string {
  const rows: Array<[string, unknown]> = [
    ['Service', context.serviceName],
    ['Booking ID', context.bookingId],
    ['Date', context.date],
    ['Time', context.time],
    ['Address', context.address],
    ['Phone', context.phone],
    ['Guests', context.guests],
    ['Staff', context.staff],
    ['Total', context.totalAmount ? `£${context.totalAmount}` : undefined],
    ['Payment', context.isPaid ? 'Paid' : 'Pending'],
    ['Status', context.status],
  ];
  const details = rows
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 0;font-size:13px;color:#8a7a6c;width:38%;">${escapeHtml(
          label,
        )}</td><td style="padding:8px 0;font-size:14px;color:#1c140d;font-weight:600;">${escapeHtml(
          value,
        )}</td></tr>`,
    )
    .join('');

  return renderEmailLayout({
    preheader: `${context.isOwner ? 'New booking request' : 'Booking confirmation'} — ${context.serviceName}`,
    title: context.isOwner ? 'New booking request' : 'Booking confirmed',
    subtitle: context.serviceName,
    year: context.year,
    content: `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.receiverName || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        ${
          context.isOwner
            ? 'You have received a new booking request.'
            : 'Your booking has been confirmed. Here are the details:'
        }
      </p>
      ${infoPanel(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${details}</table>`)}
      ${
        context.problemDescription
          ? infoPanel(
              `<div style="font-size:12px;color:#8a7a6c;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Notes</div><div style="font-size:14px;line-height:1.6;color:#3f3329;">${escapeHtml(
                context.problemDescription,
              )}</div>`,
              '#f8fafc',
              '#e2e8f0',
            )
          : ''
      }`,
  });
}

export function accessPassCodeEmailHtml(context: {
  recipientEmail: string;
  code: string;
  planName: string;
  durationDays: number;
  expiresAt?: string | Date | null;
  redemptionUrl?: string;
  recipientName?: string;
  year?: number;
}): string {
  const expires = context.expiresAt
    ? new Date(context.expiresAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;
  return renderEmailLayout({
    preheader: `Your ${context.planName} access pass`,
    title: 'Your access pass is ready',
    subtitle: context.planName,
    year: context.year,
    content: `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.recipientName || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        You have been sent a <strong>${escapeHtml(context.planName)}</strong> access pass for MCOM Mall.
      </p>
      ${codeBox(context.code, 'Access pass code')}
      <p style="margin:0;font-size:14px;line-height:1.7;color:#3f3329;">
        This pass gives you ${Number(context.durationDays)} days of access once redeemed.${
          expires ? ` The code must be redeemed by <strong>${escapeHtml(expires)}</strong>.` : ''
        }
      </p>
      ${
        context.redemptionUrl
          ? `<div style="margin-top:24px;text-align:center;">${emailButton('Redeem my pass', context.redemptionUrl)}</div>`
          : ''
      }
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#8a7a6c;">If you were not expecting this email, you can safely ignore it.</p>`,
  });
}

export function accessPassRevokedEmailHtml(context: {
  recipientEmail: string;
  planName: string;
  reason: string;
  revokedAt?: string | Date | null;
  recipientName?: string;
  supportUrl?: string;
  year?: number;
}): string {
  const revoked = context.revokedAt
    ? new Date(context.revokedAt).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;
  return renderEmailLayout({
    preheader: `Your ${context.planName} access pass was revoked`,
    title: 'Access pass revoked',
    subtitle: context.planName,
    accent: '#dc2626',
    year: context.year,
    content: `
      <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3f3329;">Hi ${escapeHtml(
        context.recipientName || 'there',
      )},</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#3f3329;">
        Your <strong>${escapeHtml(context.planName)}</strong> access pass has been revoked.
      </p>
      ${infoPanel(
        `<div style="font-size:13px;line-height:1.7;color:#3f3329;"><strong>Reason:</strong> ${escapeHtml(
          context.reason,
        )}${revoked ? `<br/><strong>Revoked at:</strong> ${escapeHtml(revoked)}` : ''}</div>`,
        '#fef2f2',
        '#fecaca',
      )}
      ${
        context.supportUrl
          ? `<div style="margin-top:24px;text-align:center;">${emailButton('Contact support', context.supportUrl, '#dc2626')}</div>`
          : ''
      }`,
  });
}
