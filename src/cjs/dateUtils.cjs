/**
 * Retorna a data e hora atuais.
 * @returns {Date}
 */
function getCurrentDate() {
  return new Date();
}

/**
 * Retorna o Unix timestamp atual em milissegundos.
 * Compatível com Date.now() e com APIs que esperam epoch em ms.
 * @returns {number}
 */
function getUnixTimestampMs() {
  return Date.now();
}

/**
 * Retorna o Unix timestamp atual em segundos inteiros.
 * @returns {number}
 */
function getUnixTimestamp() {
  return Math.floor(getUnixTimestampMs() / 1000);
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
  getUnixTimestamp,
  getUnixTimestampMs,
  getCurrentISOString,
  formatCurrentDate,
};
