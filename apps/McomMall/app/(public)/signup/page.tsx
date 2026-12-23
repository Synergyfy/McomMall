'use client';

import Auth from '@/components/auth';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { toSafeRelativePath } from '@/lib/auth-redirect';

const SignUpContent = () => {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl');
  const bookService = searchParams.get('bookService');
  const activeSection = searchParams.get('activeSection');

  // Reconstruct the final redirect path including extra params if necessary.
  let finalRedirect = toSafeRelativePath(callbackUrl);
  if (finalRedirect && (bookService || activeSection)) {
    const url = new URL(finalRedirect, 'http://mcom.local');
    if (bookService) url.searchParams.set('bookService', bookService);
    if (activeSection) url.searchParams.set('activeSection', activeSection);
    finalRedirect = `${url.pathname}${url.search}${url.hash}`;
  }

  return <Auth redirect={finalRedirect} />;
};

const SignUpPage = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <SignUpContent />
    </Suspense>
  );
};

export default SignUpPage;
