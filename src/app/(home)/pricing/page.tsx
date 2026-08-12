"use client";

import Image from "next/image";
import { dark } from "@clerk/themes";
import { PricingTable } from "@clerk/nextjs";

import { useCurrentTheme } from "@/hooks/use-current-theme";
import { useI18n } from "@/lib/i18n/i18n-context";

const Page = () => {
  const currentTheme = useCurrentTheme();
  const { t } = useI18n();

  return (
    <div className="flex flex-col max-w-3xl mx-auto w-full">
      <section className="space-y-6 pt-[16vh] 2xl:pt-48">
        <div className="flex flex-col items-center">
          <Image
            src="/logo.svg"
            alt="SparkSite"
            width={50}
            height={50}
            className="hidden md:block"
          />
        </div>
        <h1 className="text-xl md:text-3xl font-bold text-center">
          {t("pricing.title")}
        </h1>
        <p className="text-muted-foreground text-center text-sm md:text-base">
          {t("pricing.subtitle")}
        </p>
        <PricingTable
          appearance={{
            theme: currentTheme === "dark" ? dark : undefined,
            elements: {
              pricingTableCard: "border! shadow-none! rounded-lg!",
            },
          }}
        />
      </section>
    </div>
  );
};

export default Page;
