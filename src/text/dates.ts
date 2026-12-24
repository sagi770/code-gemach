const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  he: ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'],
};
export type Language = 'en' | 'he';

/** A date for people, in UTC: 27 December 2026, 27 בדצמבר 2026. */
export function formatDate(date: Date | string, language: Language = 'en'): string {
  const d = new Date(date);
  const month = MONTHS[language][d.getUTCMonth()] ?? '';
  return `${d.getUTCDate()} ${language === 'he' ? `ב${month}` : month} ${d.getUTCFullYear()}`;
}
