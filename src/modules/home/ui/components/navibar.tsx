"use client";

import Link from "next/link";
import Image from "next/image";
import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";

import { useScroll } from "@/hooks/use-scroll";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { UserControl } from "@/components/user-control";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/lib/i18n/i18n-context";

export const Navbar = () => {
  const isScrolled = useScroll();
  const { t } = useI18n();

  return (
    <nav
      className={cn(
        "p-4 bg-transparent fixed top-0 left-0 right-0 z-50 transition-all duration-200 border-b border-transparent",
        isScrolled && "bg-background border-border",
      )}
    >
      <div className="max-w-5xl mx-auto w-full flex justify-between items-center">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/logo.svg" alt="SparkSite" width={24} height={24} />
          <span className="font-semibold text-lg">SparkSite</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher variant="outline" size="sm" />
          <Show when="signed-out">
            <div className="flex gap-2">
              <SignUpButton>
                <Button variant="outline" size="sm">
                  {t("common.signUp")}
                </Button>
              </SignUpButton>
              <SignInButton>
                <Button size="sm">{t("common.signIn")}</Button>
              </SignInButton>
            </div>
          </Show>
          <Show when="signed-in">
            <UserControl showName />
          </Show>
        </div>
      </div>
    </nav>
  );
};
