import type { Locale } from '../model/constants';
import { MESSAGE_KEY, type MessageKey } from './keys';

// A word that agrees with a whole number: «1 изменение», «3 изменения», «5 изменений». The rules are
// written here because Hermes, which runs the app on the phone, has no Intl.PluralRules.

type PluralForm = 'one' | 'few' | 'many';

/** A word in each form; a language with fewer forms repeats one. */
export type CountedWord = Readonly<Record<PluralForm, MessageKey>>;

/** A change of the user's that has not reached the server. */
export const CHANGES: CountedWord = {
  one: MESSAGE_KEY.ChangesOne,
  few: MESSAGE_KEY.ChangesFew,
  many: MESSAGE_KEY.ChangesMany,
};

/** What becomes of them: «1 изменение — отправится», «3 изменения — отправятся». */
export const WILL_BE_SENT: CountedWord = {
  one: MESSAGE_KEY.WillBeSentOne,
  few: MESSAGE_KEY.WillBeSentFew,
  many: MESSAGE_KEY.WillBeSentMany,
};

/** «1 упражнение», «3 упражнения», «5 упражнений». */
export const EXERCISES: CountedWord = {
  one: MESSAGE_KEY.ExercisesOne,
  few: MESSAGE_KEY.ExercisesFew,
  many: MESSAGE_KEY.ExercisesMany,
};

/** What they do when their group goes to the archive: «1 упражнение уйдёт», «3 упражнения уйдут». */
export const WILL_GO: CountedWord = {
  one: MESSAGE_KEY.WillGoOne,
  few: MESSAGE_KEY.WillGoFew,
  many: MESSAGE_KEY.WillGoMany,
};

/** Of sets: «сделан 1 из 5 подходов», «сделано 2 из 5 подходов». */
export const DID: CountedWord = {
  one: MESSAGE_KEY.DidOne,
  few: MESSAGE_KEY.DidFew,
  many: MESSAGE_KEY.DidMany,
};

/** «из 1 подхода», «из 5 подходов». */
export const OF_SETS: CountedWord = {
  one: MESSAGE_KEY.OfSetsOne,
  few: MESSAGE_KEY.OfSetsFew,
  many: MESSAGE_KEY.OfSetsMany,
};

/** 2–4, 22–24, …, but not 12–14: the same in Russian and Polish. */
const isFew = (count: number): boolean => {
  const units = count % 10;
  const tens = Math.floor(count / 10) % 10;
  return units >= 2 && units <= 4 && tens !== 1;
};

const FORM_OF: Readonly<Record<Locale, (count: number) => PluralForm>> = {
  en: (count) => (count === 1 ? 'one' : 'many'),
  ru: (count) => {
    if (count % 10 === 1 && count % 100 !== 11) return 'one';
    return isFew(count) ? 'few' : 'many';
  },
  pl: (count) => {
    if (count === 1) return 'one';
    return isFew(count) ? 'few' : 'many';
  },
};

/** The form of `word` for `count`, a whole number. */
export const countedWordKey = (locale: Locale, count: number, word: CountedWord): MessageKey =>
  word[FORM_OF[locale](count)];
