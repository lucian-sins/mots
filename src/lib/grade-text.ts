/** A mark out of ten as each language writes it: 7,5 · 7.5 · 10. */
export const gradeText = (grade: number, locale: "es" | "en"): string => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(grade);
