import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from '@tanstack/react-query';
import { httpBatchLink, createTRPCClient, TRPCClientError } from '@trpc/client';
import { useState, ReactNode } from 'react';
import { TRPCProvider } from '../utils/trpc';
import { appRouter } from '@streamcloud/platform';

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // With SSR, we usually want to set some default staleTime
        // above 0 to avoid refetching immediately on the client
        staleTime: 1000 * 5,
      },
    },
    queryCache: new QueryCache({
      onError: (error) => {
        const message = getTrpcErrorMessage(error);
        // showErrorToast(message);
        console.log("Query Error:", message);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        const message = getTrpcErrorMessage(error);
        // showErrorToast(message);
        console.log("Mutation Error:", message);
      },
    }),
  });
}

function getTrpcErrorMessage(error: unknown): string {
  if (error instanceof TRPCClientError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unknown error occurred.";
}

function getQueryClient() {
    return makeQueryClient();
}
// function createWebsocketUrl() {
//     let wsPort = 5050
//     let wsHost = 'localhost'
//     let wsProtocol = 'ws'

//     if (typeof window !== "undefined") {
//       wsPort = Number(localStorage.getItem('ws_port')) || 5050
//       wsHost = localStorage.getItem('ws_host') || 'localhost'
//       wsProtocol = localStorage.getItem('ws_protocol') || 'ws'
//     }
//     return `${wsProtocol}://${wsHost}:${wsPort}`;
// }
export const TrpcProviderComponent = ({ children }: { children: ReactNode }) => {
  const queryClient = getQueryClient();
  const [trpcClient] = useState(() =>
    createTRPCClient<typeof appRouter>({
      links: [
        // wsLink({
        //     client: createWSClient({
        //         url: createWebsocketUrl(),
        //     }),
        // })
        httpBatchLink({
          url: 'http://localhost:3000/trpc',
          // Optional: Add headers or other configuration
          // headers() {
          //   return {
          //     authorization: getAuthToken(),
          //   };
          // },
        }),
      ],
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}