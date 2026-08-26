"use client";

import React from "react";
import { AlertCircle, RefreshCw, KeyRound, ShieldAlert, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signIn } from "next-auth/react";

interface ApiErrorCardProps {
  statusCode?: number;
  error?: string;
  message?: string;
  endpoint?: string;
  onRetry?: () => void;
  className?: string;
}

export function ApiErrorCard({
  statusCode = 500,
  error = "API Request Failed",
  message = "An unexpected error occurred while communicating with the server.",
  endpoint,
  onRetry,
  className = "",
}: ApiErrorCardProps) {
  const isAuthError = statusCode === 401;
  const isForbidden = statusCode === 403;
  const isRateLimited = statusCode === 429;

  return (
    <div
      className={`rounded-xl border border-destructive/30 bg-destructive/10 p-4 sm:p-5 text-foreground font-mono space-y-3 shadow-lg ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-destructive/20 border border-destructive/30 flex items-center justify-center text-destructive shrink-0">
            {isAuthError ? (
              <KeyRound className="h-4 w-4" />
            ) : isForbidden ? (
              <ShieldAlert className="h-4 w-4" />
            ) : isRateLimited ? (
              <WifiOff className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant="outline"
                className="bg-destructive text-white border-destructive font-bold text-[10px] px-2 py-0.2"
              >
                HTTP {statusCode}
              </Badge>
              <span className="text-xs font-bold text-destructive truncate">{error}</span>
            </div>
            {endpoint && (
              <span className="text-[10px] text-muted-foreground block truncate mt-0.5">
                Endpoint: {endpoint}
              </span>
            )}
          </div>
        </div>

        {isAuthError ? (
          <Button
            size="sm"
            onClick={() => signIn("spotify")}
            className="bg-primary text-primary-foreground font-bold text-xs h-8 px-3 shrink-0 shadow-sm shadow-primary/25"
          >
            Reconnect
          </Button>
        ) : onRetry ? (
          <Button
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="border-white/10 hover:bg-white/5 text-xs h-8 px-3 shrink-0 gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        ) : null}
      </div>

      <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 text-[11px] text-muted-foreground leading-relaxed">
        <strong className="text-foreground block mb-0.5">Diagnostic Reason:</strong>
        <span>{message}</span>
      </div>
    </div>
  );
}
