/**
 * Bengali text normalisation.
 *
 * য়, ড়, ঢ় can be typed two ways: as one code point (U+09DF, U+09DC, U+09DD) or as the base
 * letter + nukta (U+09AF/U+09A1/U+09A2 + U+09BC). They look identical but do not match in a
 * database search. Unicode NFC produces the two-code-point form (the single code points are
 * composition exclusions), and that is what phone keyboards type, so it is our canonical form.
 */
export function normalizeBn(input: string): string {
  if (!input) return input;
  return input
    .normalize('NFC')
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .replace(/\u09DC/g, '\u09A1\u09BC')
    .replace(/\u09DD/g, '\u09A2\u09BC');
}

/** The single-code-point spelling of the same text (used only to match older stored rows). */
export function precomposeBn(input: string): string {
  return normalizeBn(input)
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD');
}

/** Normalises optional text fields; keeps null/undefined as they are. */
export function normalizeBnOpt<T extends string | null | undefined>(input: T): T {
  return (typeof input === 'string' ? normalizeBn(input) : input) as T;
}
