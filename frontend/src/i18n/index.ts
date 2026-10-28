// Texts per language without a library: t(language, key).
import type { Language } from "../api/types";
import { de } from "./de";
import { en } from "./en";

export type Messages = typeof de;

const messages: Record<Language, Messages> = { de, en };

export function t(language: Language, key: keyof Messages): string {
  return messages[language][key];
}
