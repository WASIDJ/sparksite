"use client";

import { ErrorFallback } from "@/components/error-fallback";

interface Props {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}

const ErrorPage = ({ error, unstable_retry }: Props) => {
  return (
    <ErrorFallback
      error={error}
      resetErrorBoundary={unstable_retry}
      fullPage
    />
  );
};

export default ErrorPage;
