"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  ReactNode,
} from "react";
import { translations, Language } from "./translations";
import { zhCN, enUS } from "date-fns/locale";

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (path: string, params?: Record<string, string | number>) => any;
  dateLocale: typeof zhCN;
}

const STORAGE_KEY = "sparksite_language";

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const I18nProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>("zh");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Language | null;
      if (saved === "en" || saved === "zh") {
        setLanguageState(saved);
      } else {
        const browserLang = navigator.language.toLowerCase();
        if (browserLang.startsWith("zh")) {
          setLanguageState("zh");
        } else {
          setLanguageState("en");
        }
      }
    } catch {
      // Ignore SSR / localStorage errors
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
      document.cookie = `${STORAGE_KEY}=${lang}; path=/; max-age=31536000`;
    } catch (e) {
      console.error("Failed to save language preference:", e);
    }
  };

  const t = useMemo(() => {
    return (path: string, params?: Record<string, string | number>): any => {
      const keys = path.split(".");
      let current: any = translations[language] || translations.zh;
      for (const k of keys) {
        if (current && typeof current === "object" && k in current) {
          current = current[k];
        } else {
          // fallback to en
          let fallback: any = translations.en;
          for (const fk of keys) {
            if (fallback && typeof fallback === "object" && fk in fallback) {
              fallback = fallback[fk];
            } else {
              return path;
            }
          }
          current = fallback;
          break;
        }
      }

      if (typeof current === "string" && params) {
        let result = current;
        Object.entries(params).forEach(([key, val]) => {
          result = result.replace(new RegExp(`\\{${key}\\}`, "g"), String(val));
        });
        return result;
      }

      return current;
    };
  }, [language]);

  const dateLocale = language === "zh" ? zhCN : enUS;

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, dateLocale }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return context;
};
