import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import kn from "./kn.json";

/** Kannada strings arrive with the Stage 1 content freeze; until then missing keys fall back to English. */
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "kn", label: "ಕನ್ನಡ" },
] as const;

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, kn: { translation: kn } },
  lng: localStorage.getItem("lang") ?? "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setLanguage(code: string) {
  localStorage.setItem("lang", code);
  void i18n.changeLanguage(code);
  document.documentElement.lang = code;
}

export default i18n;
