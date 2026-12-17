import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Dashboard Preview',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export default function DashboardPreviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
