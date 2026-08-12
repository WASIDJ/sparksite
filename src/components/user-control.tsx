"use client";

import { dark } from "@clerk/themes";
import { SignInButton, SignUpButton, Show, UserButton } from "@clerk/nextjs";
import { useCurrentTheme } from "@/hooks/use-current-theme";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/i18n-context";

interface Props {
  showName?: boolean;
}

export const UserControl = ({ showName }: Props) => {
  const currentTheme = useCurrentTheme();
  const { t } = useI18n();

  return (
    <div className="flex items-center gap-2">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <Button variant="ghost" size="sm">
            {t("common.signIn")}
          </Button>
        </SignInButton>
        <SignUpButton mode="modal">
          <Button size="sm">
            {t("common.signUp")}
          </Button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton
          showName={showName}
          appearance={{
            elements: {
              userButtonBox: "rounded-md!",
              userButtonAvatarBox: "rounded-md! size-8!",
              userButtonTrigger: "rounded-md!",
            },
            theme: currentTheme === "dark" ? dark : undefined,
          }}
        />
      </Show>
    </div>
  );
};
