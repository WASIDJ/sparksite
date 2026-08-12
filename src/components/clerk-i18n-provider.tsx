"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import { zhCN, enUS } from "@clerk/localizations";
import { useI18n } from "@/lib/i18n/i18n-context";
import { ReactNode } from "react";

export const ClerkI18nProvider = ({ children }: { children: ReactNode }) => {
  const { language } = useI18n();

  return (
    <ClerkProvider
      appearance={{ theme: shadcn }}
      localization={language === "zh" ? zhCN : enUS}
    >
      {children}
    </ClerkProvider>
  );
};
