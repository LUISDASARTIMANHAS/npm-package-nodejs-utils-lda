/**
 * Retorna a data e hora atuais.
 * @returns {Date}
 */
export function getCurrentDate() {
  return new Date();
}

/**
 * Retorna a data e hora atuais no formato ISO 8601.
 * @returns {string}
 */
export function getCurrentISOString() {
  return getCurrentDate().toISOString();
}

/**
 * Formata a data e hora atuais conforme a localidade informada.
 * @param {string|string[]} [locale]
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export function formatCurrentDate(locale, options) {
  return getCurrentDate().toLocaleString(locale, options);
}
