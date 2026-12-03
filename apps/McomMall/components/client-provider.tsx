'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import React, { useEffect } from 'react';
import { getAccessToken } from '@/lib/auth-cookies';
import { setBearerToken } from '@/service/api';
import { Provider, useDispatch } from 'react-redux';
import { store } from '@/service/store/store';
import { loadAuthFromCookies } from '@/service/store/authSlice';
import { useTokenRefresh } from '@/service/auth/useTokenRefresh';
import { PayPalScriptProvider } from '@paypal/react-paypal-js';
import { MarketplaceProvider } from '@/context/MarketplaceContext';
import { ImageCropProvider } from '@/components/media/ImageCropProvider';

const AuthLoader = ({ children }: { children: React.ReactNode }) => {
  const dispatch = useDispatch();
  useTokenRefresh();

  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      setBearerToken(token);
      dispatch(loadAuthFromCookies());
    }
  }, [dispatch]);

  return <>{children}</>;
};

export function ClientProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = React.useState(() => new QueryClient());

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MarketplaceProvider>
          <PayPalScriptProvider
            options={{
              clientId: process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID!,
            }}
          >
            <AuthLoader>
              <ImageCropProvider>{children}</ImageCropProvider>
            </AuthLoader>
          </PayPalScriptProvider>
        </MarketplaceProvider>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </Provider>
  );
}
