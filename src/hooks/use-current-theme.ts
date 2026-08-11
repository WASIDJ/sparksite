import { useTheme } from "@wrksz/themes/client";

export const useCurrentTheme = () => {
  const { theme, systemTheme } = useTheme();

  if (theme === "dark" || theme === "light") {
    return theme;
  }

  return systemTheme;
};
