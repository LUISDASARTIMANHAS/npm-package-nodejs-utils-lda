// configHelper.cjs
const fs = require("fs");
const { fwrite, fopen } = require("./autoFileSysModule.cjs");
const defaultConfig = require("../default-config.json");

function configExist() {
  if (!fs.existsSync("config.json")) {
    console.warn("\n[configExist] creating config...\n");
    fwrite("config.json", {});
  }
}
configExist();

function getConfig() {
  configExist();
  const config = fopen("config.json");
  console.log("[configExist] load config!");
  return config;
}

function saveConfig(data) {
  const config = fwrite("config.json", data);
  console.log("[configExist] save config!");
  return config;
}


/**
 * Define valor no config usando path (ex: "discordLogs.color")
 * @param {string} key
 * @param {any} value
 * @returns {void}
 */
function isUnsafeKeySegment(segment) {
  return segment === "__proto__" || segment === "prototype" || segment === "constructor";
}

function checkConfigValue(key, value) {
  if (typeof key !== "string" || key.trim() === "") {
    throw new Error("[checkConfigValue] key must be a non-empty string");
  }

  const loadedConfig = getConfig();
  const keys = key.split(".");

  if (keys.some((segment) => !segment || isUnsafeKeySegment(segment))) {
    throw new Error("[checkConfigValue] invalid or unsafe config key path");
  }

  let defaultValue = value;
  if (arguments.length < 2) {
    let currentDefault = defaultConfig;
    for (const segment of keys) {
      if (
        !currentDefault ||
        typeof currentDefault !== "object" ||
        !Object.prototype.hasOwnProperty.call(currentDefault, segment)
      ) {
        throw new Error(`[checkConfigValue] no default configured for "${key}"`);
      }
      currentDefault = currentDefault[segment];
    }
    defaultValue = currentDefault;
  }

  const safeConfigs = Object.create(null);
  if (loadedConfig && typeof loadedConfig === "object" && !Array.isArray(loadedConfig)) {
    Object.assign(safeConfigs, loadedConfig);
  }

  let current = safeConfigs;

  // percorre até a última chave
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    const hasOwn = Object.prototype.hasOwnProperty.call(current, k);
    const next = hasOwn ? current[k] : undefined;
    const isSafeObject =
      next &&
      typeof next === "object" &&
      !Array.isArray(next) &&
      (Object.getPrototypeOf(next) === null || Object.getPrototypeOf(next) === Object.prototype);

    // só faz merge recursivo em propriedade própria e objeto seguro; caso contrário cria objeto sem protótipo
    if (!hasOwn || !isSafeObject) {
      current[k] = Object.create(null);
    }

    current = current[k];
  }

  const lastKey = keys[keys.length - 1];

  if (isUnsafeKeySegment(lastKey)) {
    throw new Error("[checkConfigValue] invalid or unsafe config key path");
  }

  const currentProto = Object.getPrototypeOf(current);
  const isSafeCurrentContainer =
    current &&
    typeof current === "object" &&
    !Array.isArray(current) &&
    (currentProto === null || currentProto === Object.prototype);

  if (!isSafeCurrentContainer) {
    throw new Error("[checkConfigValue] refusing to write into unsafe object");
  }

  // só define se não existir como propriedade própria ou se estiver undefined
  if (
    !Object.prototype.hasOwnProperty.call(current, lastKey) ||
    current[lastKey] === undefined
  ) {
    current[lastKey] = defaultValue;
    saveConfig(safeConfigs);
  }
}

module.exports = { configExist,getConfig,saveConfig,checkConfigValue };
