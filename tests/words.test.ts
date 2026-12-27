import { expect, test } from "vitest";
import { enoughWords } from "../src/check.ts";
import { words as first, type Language } from "../src/i18n.ts";
import { more } from "../src/more-words.ts";

// Both files together: nothing may be in one of them twice under the same name.
const words = { en: { ...first.en, ...more.en }, si: { ...first.si, ...more.si }, ta: { ...first.ta, ...more.ta } };
const all = Object.entries(words.en), OTHER: [Language, RegExp][] = [["si", /[\u0D80-\u0DFF]/], ["ta", /[\u0B80-\u0BFF]/]];
const slots = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();

test("every Sinhala and Tamil line is filled in, in its own script, with the same blanks to fill", () => {
  for (const [lang, script] of OTHER) for (const [key, en] of all) {
    const said = words[lang][key as keyof typeof words.en];
    expect(said.trim(), `${lang} ${key}`).not.toBe("");
    expect(slots(said), `${lang} ${key}`).toBe(slots(en));
    // Lines with only numbers and signs, such as "{0} / {1}", are the same in every language.
    if (/\p{L}/u.test(said)) expect(said, `${lang} ${key}`).toMatch(script);
  }
});
test("no line is left in another language's script", () => {
  for (const [key, en] of all) expect(en, key).not.toMatch(/[\u0B80-\u0BFF\u0D80-\u0DFF]/);
  for (const key of Object.keys(words.si) as (keyof typeof words.si)[]) { expect(words.si[key], key).not.toMatch(/[\u0B80-\u0BFF]/); expect(words.ta[key], key).not.toMatch(/[\u0D80-\u0DFF]/); }
});
test("nothing on the site sounds like a test, a template or a developer", () => {
  for (const [key, en] of all) expect(en, key).not.toMatch(/lorem|dummy|placeholder|localhost|todo|error code|invalid|submit(?!ted)|null|undefined| — /i);
});
test("a name stands for one line only", () => expect(Object.keys(more.en).filter((k) => k in first.en)).toEqual([]));
test("the line that stands in for a voice message is long enough to be accepted", () => { for (const l of ["en", "si", "ta"] as const) expect(enoughWords(more[l].voice_only), l).toBe(true); });
