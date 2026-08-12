import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@clerk/nextjs";
import { CrownIcon } from "lucide-react";
import { formatDuration, intervalToDuration } from "date-fns";

import { Button } from "@/components/ui/button";

interface Props {
  points: number;
  msBeforeNext: number;
}

export const Usage = ({ points, msBeforeNext }: Props) => {
  const { has } = useAuth();
  const hasProAccess = has?.({ plan: "pro" });

  const resetTime = useMemo(() => {
    try {
      return formatDuration(
        intervalToDuration({
          start: 0,
          end: msBeforeNext,
        }),
        { format: ["months", "days", "hours"] },
      );
    } catch (error) {
      console.error("Error formatting duration ", error);
      return "unknown";
    }
  }, [msBeforeNext]);

  return (
    <div className="rounded-t-xl bg-background border border-b-0 p-2.5">
      <div className="flex items-center gap-x-2">
        <div>
          <p className="text-sm">
            {points} {hasProAccess ? "" : "free"} credits remaining
          </p>
          <p className="text-xs text-muted-foreground">Resets in {resetTime}</p>
        </div>
        {!hasProAccess && (
          <Button
            render={({ className }) => (
              <Link
                href="/pricing"
                className={`${className} flex items-center gap-2`}
              >
                <CrownIcon /> Upgrade
              </Link>
            )}
            size="sm"
            variant="tertiary"
            className="ml-auto"
          />
        )}
      </div>
    </div>
  );
};
