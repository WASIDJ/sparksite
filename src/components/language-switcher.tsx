"use client";

import { useI18n } from "@/lib/i18n/i18n-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GlobeIcon, CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface LanguageSwitcherProps {
  variant?: "ghost" | "outline" | "tertiary" | "secondary";
  size?: "sm" | "default" | "icon";
  className?: string;
  showText?: boolean;
}

export const LanguageSwitcher = ({
  variant = "ghost",
  size = "sm",
  className,
  showText = true,
}: LanguageSwitcherProps) => {
  const { language, setLanguage, t } = useI18n();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            size={size}
            className={cn("gap-1.5 text-xs font-medium", className)}
            aria-label={t("common.language")}
          >
            <GlobeIcon className="size-4 text-muted-foreground shrink-0" />
            {showText && <span>{language === "zh" ? "中文" : "EN"}</span>}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-32 z-50">
        <DropdownMenuItem
          onClick={() => setLanguage("zh")}
          className="justify-between cursor-pointer"
        >
          <span>简体中文</span>
          {language === "zh" && <CheckIcon className="size-4 ml-2" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => setLanguage("en")}
          className="justify-between cursor-pointer"
        >
          <span>English</span>
          {language === "en" && <CheckIcon className="size-4 ml-2" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
