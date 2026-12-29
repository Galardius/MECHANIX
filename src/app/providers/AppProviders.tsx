import * as React from 'react';
import {DirectionProvider} from '@radix-ui/react-direction';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {TooltipProvider} from '@/components/ui/tooltip';
import {Toaster} from '@/components/ui/sonner';
import {ApiClientError} from '@/services/apiClient';
import {ThemeProvider} from './ThemeProvider';
import {AuthProvider, type AuthProviderProps} from './AuthProvider';

export function shouldRetryQueryError(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (error instanceof ApiClientError && error.status < 500) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return true;
}

export function createAppQueryClient(): QueryClient {
  const isTestEnv = import.meta.env.MODE === 'test';
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: isTestEnv ? false : shouldRetryQueryError,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        staleTime: 60_000,
      },
    },
  });
}

export interface AppProvidersProps {
  readonly children: React.ReactNode;
  readonly queryClient?: QueryClient;
  readonly authProps?: Omit<AuthProviderProps, 'children'>;
}

export function AppProviders({children, queryClient, authProps}: AppProvidersProps) {
  const [client] = React.useState(() => queryClient ?? createAppQueryClient());

  return (
    <DirectionProvider dir="rtl">
      <QueryClientProvider client={client}>
        <AuthProvider {...authProps}>
          <ThemeProvider>
            <TooltipProvider delayDuration={250}>
              {children}
              <Toaster />
            </TooltipProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </DirectionProvider>
  );
}
