import * as React from 'react';
import {DirectionProvider} from '@radix-ui/react-direction';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {TooltipProvider} from '@/components/ui/tooltip';
import {Toaster} from '@/components/ui/sonner';
import {ThemeProvider} from './ThemeProvider';
import {AuthProvider, type AuthProviderProps} from './AuthProvider';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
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
