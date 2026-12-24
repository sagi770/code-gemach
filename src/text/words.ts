// Words that suggest an issue touches the calendar, zmanim or halacha. They only lead to a warning, so a miss or an
// extra hit costs little.
const ENGLISH = [
  'adar', 'alos', 'candle lighting', 'chametz', 'chanukah', 'cheshvan', 'daf yomi', 'dawn', 'dusk', 'elul', 'eruv', 'gematria', 'gematriya',
  'halacha', 'halachic', 'halakha', 'halakhic', 'havdalah', 'hebrew date', 'hebrew dates', 'hebrew calendar', 'iyar', 'jewish calendar', 'kislev',
  'leap year', 'luach', 'molad', 'nightfall', 'nisan', 'omer', 'parasha', 'parsha', 'pesach', 'plag', 'purim', 'rosh chodesh', 'rosh hashanah',
  'shabbat', 'shabbos', 'shavuot', 'shema', 'shevat', 'sivan', 'sukkot', 'sunrise', 'sunset', 'tammuz', 'tevet', 'tishrei', 'tzeis', 'tzeit',
  'yahrzeit', 'yom kippur', 'yom tov', 'zman', 'zmanim',
];
const HEBREW = [
  'זמני היום', 'זמן תפילה', 'זמני תפילה', 'הלכה', 'הלכתי', 'הלכתית', 'לוח שנה', 'לוח עברי', 'תאריך עברי', 'תאריכים עבריים', 'שקיעה', 'זריחה', 'הנץ',
  'צאת הכוכבים', 'עלות השחר', 'מולד', 'ראש חודש', 'הדלקת נרות', 'הבדלה', 'פרשת השבוע', 'ספירת העומר', 'קריאת שמע', 'פלג המנחה', 'שבת', 'יום טוב',
  'יארצייט', 'דף יומי', 'ניסן', 'אייר', 'סיוון', 'תמוז', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר',
];

const found = (text: string, word: string): boolean =>
  /[א-ת]/.test(word) ? new RegExp(`(?<![א-ת])[ובהכלמש]{0,3}${word}(?![א-ת])`).test(text) : new RegExp(`\\b${word}\\b`, 'i').test(text);

export const calendarWords = (text: string): string[] => [...ENGLISH, ...HEBREW].filter((word) => found(text, word));
