import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@clerk/nextjs";
import { CrownIcon } from "lucide-react";
import { formatDuration, intervalToDuration } from "date-fns";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/i18n-context";

interface Props {
  points: number;
  msBeforeNext: number;
}

export const Usage = ({ points, msBeforeNext }: Props) => {
  const { has } = useAuth();
  const hasProAccess = has?.({ plan: "pro" });
  const { t, dateLocale } = useI18n();

  const resetTime = useMemo(() => {
    try {
      return formatDuration(
        intervalToDuration({
          start: 0,
          end: msBeforeNext,
        }),
        { format: ["months", "days", "hours"], locale: dateLocale },
      );
    } catch (error) {
      console.error("Error formatting duration ", error);
      return "unknown";
    }
  }, [msBeforeNext, dateLocale]);

  return (
    <div className="rounded-t-xl bg-background border border-b-0 p-2.5">
      <div className="flex items-center gap-x-2">
        <div>
          <p className="text-sm">
            {hasProAccess
              ? t("project.proCreditsRemaining", { points })
              : t("project.freeCreditsRemaining", { points })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("project.resetsIn", { time: resetTime })}
          </p>
        </div>
        {!hasProAccess && (
          <Button
            render={({ className }) => (
              <Link
                href="/pricing"
                className={`${className} flex items-center gap-2`}
              >
                <CrownIcon /> {t("common.upgrade")}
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
