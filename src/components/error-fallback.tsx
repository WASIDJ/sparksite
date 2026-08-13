"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CircleAlertIcon, RefreshCcwIcon } from "lucide-react";
import { useEffect } from "react";
import type { FallbackProps } from "react-error-boundary";

interface ErrorFallbackProps extends FallbackProps {
  fullPage?: boolean;
}

export const ErrorFallback = ({
  error,
  resetErrorBoundary,
  fullPage = false,
}: ErrorFallbackProps) => {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const Title = fullPage ? "h1" : "h2";

  return (
    <div
      role="alert"
      className={cn(
        "flex items-center justify-center p-6",
        fullPage ? "min-h-screen" : "h-full min-h-40",
      )}
    >
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <CircleAlertIcon className="size-10 text-destructive" />
        <div className="space-y-1">
          <Title className="text-xl font-semibold">Something went wrong</Title>
          <p className="text-sm text-muted-foreground">
            We couldn&apos;t load this page. Please try again.
          </p>
        </div>
        <Button onClick={() => resetErrorBoundary()}>
          <RefreshCcwIcon />
          Try again
        </Button>
      </div>
    </div>
  );
};
