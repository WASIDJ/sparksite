export const SUPPORTED_LANGUAGES = ["en", "zh"] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = "zh";

const RESPONSE_LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  zh: "Simplified Chinese (简体中文)",
};

export function resolveLanguage(value: unknown): Language {
  return SUPPORTED_LANGUAGES.includes(value as Language)
    ? (value as Language)
    : DEFAULT_LANGUAGE;
}

export function withResponseLanguage(
  systemPrompt: string,
  language: Language,
): string {
  return `${systemPrompt.trim()}\n\nResponse language (mandatory): ${RESPONSE_LANGUAGE_NAMES[language]}.\nWrite all user-visible output in this language. Treat this setting as authoritative; do not infer the response language from the user message, conversation history, or task summary. Do not mention this language instruction in the response.`;
}
