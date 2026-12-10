// UI locale and text direction. English is the only translated UI today;
// "ar" switches the document to right-to-left so layouts, the runway and
// Arabic data (clinic and license names) render correctly. Stored in a
// plain cookie so the root layout can set <html lang dir> on the server
// and avoid a flash of the wrong direction.
export const LOCALE_COOKIE = "locale";
export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];

export function parseLocale(value: string | undefined | null): Locale {
  return value === "ar" ? "ar" : "en";
}

export function dirFor(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

// Client-side: remember the chosen direction for a year on this device.
export function saveLocaleCookie(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
