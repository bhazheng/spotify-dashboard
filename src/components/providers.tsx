"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { SessionProvider } from "next-auth/react";
import React, { useState } from "react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { AudioPreviewProvider } from "@/lib/audio-preview-context";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 15, // 15 minutes session caching
            gcTime: 1000 * 60 * 60 * 24, // 24 hours cache retention
            refetchOnWindowFocus: false,
            retry: (failureCount, error: unknown) => {
              if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 429) {
                return false; // don't spam 429
              }
              return failureCount < 2;
            },
          },
        },
      })
  );

  return (
    <SessionProvider refetchInterval={0} refetchOnWindowFocus={false}>
      <QueryClientProvider client={queryClient}>
        <AudioPreviewProvider>
          <TooltipProvider delay={150}>
            {children}
          </TooltipProvider>
        </AudioPreviewProvider>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </SessionProvider>
  );
}
