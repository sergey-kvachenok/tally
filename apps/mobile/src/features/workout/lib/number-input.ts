// Direct input of a number from the numeric keyboard: dot and comma are the same decimal
// separator (UI principles); anything else is not a number. Never clamps, never guesses.

const NUMBER = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/** The typed number, or null when the text is empty or not a non-negative decimal. */
export const parseNumberInput = (text: string): number | null => {
  const trimmed = text.trim();
  if (!NUMBER.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
};

/** Seconds typed as "m:ss" or as plain seconds; null when it is neither. */
export const parseDurationInput = (text: string): number | null => {
  const match = /^(\d+):([0-5]\d)$/.exec(text.trim());
  if (match === null) {
    const seconds = parseNumberInput(text);
    return seconds === null ? null : Math.round(seconds);
  }
  return Number(match[1]) * 60 + Number(match[2]);
};
