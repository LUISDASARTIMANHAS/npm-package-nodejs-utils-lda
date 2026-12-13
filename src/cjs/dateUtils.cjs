/**
 * Retorna a data e hora atuais.
 * @returns {Date}
 */
function getCurrentDate() {
  return new Date();
}

/**
 * Retorna a data e hora atuais no formato ISO 8601.
 * @returns {string}
 */
function getCurrentISOString() {
  return getCurrentDate().toISOString();
}

/**
 * Formata a data e hora atuais conforme a localidade informada.
 * @param {string|string[]} [locale]
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
function formatCurrentDate(locale, options) {
  return getCurrentDate().toLocaleString(locale, options);
}

module.exports = {
  getCurrentDate,
  getCurrentISOString,
  formatCurrentDate,
};
