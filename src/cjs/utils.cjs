const fs = require("fs");
const path = require("path");
const os = require("os");
const express = require("express");
const { fwrite, autoLoader } = require("./autoFileSysModule.cjs");
const xss = require("xss");
const { log, logError } = require("./logger/index.cjs");
const {
  httpBadRequest,
  httpUnauthorized,
  httpForbidden,
} = require("./router/exceptionAPI.cjs");
const modulePath = path.resolve(
  path.join(
    "node_modules",
    "npm-package-nodejs-utils-lda",
    "src",
    "public",
    "pages",
  ),
);

const modulePublicFolder = path.join(
  "node_modules",
  "npm-package-nodejs-utils-lda",
  "src",
  "public",
);

// arquivos que o servidor do usuario poderia ter
let forbiddenFilePath = verifyHostedFiles("forbidden");
let notfoundFilePath = verifyHostedFiles("not-found");
let landingFilePath = verifyHostedFiles("index");

function verifyHostedFiles(filePathName) {
  let filePath = path.resolve(
    path.join("src", "pages", `${filePathName}.html`),
  );
  // Verifica se o arquivo .html existe
  if (!fs.existsSync(filePath)) {
    const defaultForbiddenFilePath = path.join(
      modulePath,
      `${filePathName}.html`,
    );

    console.error(
      `\n[npm-package-nodejs-utils-lda] WARN: not found: ${filePath} using: ${defaultForbiddenFilePath}\n`,
    );
    // usa o default da blibioteca
    filePath = defaultForbiddenFilePath;
  }
  return filePath;
}

function getRandomInt(max) {
  return Math.floor(Math.random() * max);
}

function getRandomBin(max) {
  return Math.floor(Math.random() * max).toString(2);
}

function getRandomHex(max) {
  return Math.floor(Math.random() * max).toString(16);
}

function generateToken() {
  let token = "";
  let tentativas = 0;
  const maxLength = 32;

  while (token.length < maxLength) {
    // Gera um valor hexadecimal
    let hex = getRandomHex(256);
    // Adiciona o valor ao token
    token += hex;
    tentativas++;
  }
  console.log(`Generated Token in ${tentativas} attempts`);

  // Garante que o token tenha exatamente 32 caracteres
  return token.substring(0, maxLength);
}

function formatDate(dateString) {
  const options = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  };
  const date = new Date(dateString);
  return date.toLocaleString("pt-BR", options);
}

function sanitize(text) {
  if (typeof text === "string") {
    return text.replace(/[^a-zA-Z0-9://\s]/g, "");
  }
  return null; // ou outra ação apropriada caso não seja uma string
}

function SanitizeXSS(object) {
  for (const key in object) {
    const values = object[key];
    object[key] = xss(values);
  }
}

function resolveApiKeyState(keyHeader, key, req, options = {}) {
  let exists = false;
  let entry = null;

  if (typeof key === "string") {
    exists = key === keyHeader;
  } else if (Array.isArray(key)) {
    const match = key.find((item) =>
      typeof item === "string"
        ? item === keyHeader
        : item && typeof item === "object" && item.key === keyHeader,
    );
    if (match !== undefined) {
      exists = true;
      entry = typeof match === "object" ? match : null;
    }
  } else if (key && typeof key === "object") {
    if (Object.prototype.hasOwnProperty.call(key, keyHeader)) {
      exists = true;
      entry = key[keyHeader];
    }
  }

  if (!exists) {
    return { exists: false, hasAccess: false };
  }

  let hasAccess = entry !== false;

  if (entry && typeof entry === "object") {
    if (
      entry.hasAccess === false ||
      entry.access === false ||
      entry.active === false ||
      entry.enabled === false ||
      (typeof entry.expiresAt === "number" && Date.now() > entry.expiresAt)
    ) {
      hasAccess = false;
    } else if (Array.isArray(entry.allowedRoutes) && req?.path) {
      hasAccess = entry.allowedRoutes.some((route) =>
        new RegExp(`^${String(route).replace(/\*/g, ".*")}$`).test(req.path),
      );
    }
  }

  if (hasAccess && options) {
    if (options.hasAccess === false) {
      hasAccess = false;
    } else if (
      typeof options.hasAccess === "function" &&
      !options.hasAccess(keyHeader, req)
    ) {
      hasAccess = false;
    }

    if (hasAccess && options.allowedKeys !== undefined) {
      const allowedList = Array.isArray(options.allowedKeys)
        ? options.allowedKeys
        : typeof options.allowedKeys === "string"
          ? [options.allowedKeys]
          : [];
      hasAccess = allowedList.includes(keyHeader);
    }
  }

  return { exists: true, hasAccess, entry };
}

/**
 * Validates the API key in the `authorization` header, returning 400 (missing/invalid header),
 * 401 (key does not exist), or 403 (key exists without access).
 */
function validadeApiKey(req, res, next, key, options = {}) {
  const keyHeader = req?.headers?.["authorization"];

  if (typeof keyHeader !== "string" || keyHeader.trim() === "") {
    return httpBadRequest(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Cabeçalho 'authorization' ausente ou inválido // Missing or invalid 'authorization' header.",
      { header: "authorization is required and must be a non-empty string" },
    );
  }

  const { exists, hasAccess, entry } = resolveApiKeyState(keyHeader, key, req, options);

  if (!exists) {
    return httpUnauthorized(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Chave de API inexistente ou não reconhecida // API key does not exist or is unrecognized.",
      { header: "authorization key does not exist or is invalid" },
    );
  }

  if (!hasAccess) {
    return httpForbidden(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Acesso negado para API // Access denied for API.",
      { header: "authorization key does not have permission for this API" },
    );
  }

  if (req && typeof req === "object" && entry && typeof entry === "object") {
    req.apiKey = {
      id: entry.id || null,
      userId: entry.userId || null,
      label: entry.label || null,
      allowedRoutes: entry.allowedRoutes || null,
      metadata: entry.metadata || {},
    };
  }

  return next();
}

function conversorSimEnao(value) {
  if (value) {
    return "✔Voce foi autorizado, esta tudo correto";
  }
  return "⚠Esta faltando algo ou não foi autorizado!";
}

function notfound(res) {
  console.error("notfound 404");
  res.status(404);
  res.sendFile(notfoundFilePath);
}

function forbidden(res, error) {
  console.error("forbidden 403");
  res.status(403);
  if (error) {
    return res.json(error);
  }
  res.sendFile(forbiddenFilePath);
}

function landingPage(res) {
  res.status(200);
  res.sendFile(landingFilePath);
}

function unauthorized(res, error) {
  console.error("unauthorized 401");
  res.status(401);
  if (error) {
    return res.json(error);
  }
  res.sendStatus(401);
}

function serverTry(res, callback) {
  try {
    callback();
  } catch (err) {
    res.sendStatus(500);
    console.error(err);
  }
}

function exposeFolders(app, folderPath, route) {
  // Resolve o caminho combinando o local do arquivo atual com a pasta desejada
  const absolutePath = path.isAbsolute(folderPath)
    ? folderPath
    : path.resolve(folderPath);
  const sanitizedRoute = route || "/";

  console.log(`\n\t[SYSTEM] AUTO EXPOSE FOLDER: ${absolutePath}`);

  // É recomendável usar o caminho absoluto aqui também para evitar erros de runtime
  app.use(sanitizedRoute, express.static(absolutePath));

  return true;
}

function exposePublicFolder(app) {
  const publicItens = path.join("public");
  const route = "/public";
  exposeFolders(app, publicItens, route);
  exposeFolders(app, modulePublicFolder, route);
}

function exposeLogsFolder(app) {
  const publicItens = path.join("logs");
  const route = "/logs";
  exposeFolders(app, publicItens, route);
}

/**
 * Resume interfaces de rede sem dados sensíveis
 * @param {Object} interfaces
 * @return {{interfaces:number, ipv4:boolean, ipv6:boolean}}
 */
function sanitizeNetworkInterfaces(interfaces) {
  let hasIPv4 = false;
  let hasIPv6 = false;
  let count = 0;

  for (const iface of Object.values(interfaces)) {
    count++;
    for (const addr of iface) {
      if (addr.family === "IPv4" && !addr.internal) hasIPv4 = true;
      if (addr.family === "IPv6" && !addr.internal) hasIPv6 = true;
    }
  }

  return {
    interfaces: count,
    ipv4: hasIPv4,
    ipv6: hasIPv6,
  };
}

function fileExistAndCreate(filePath, defaultContent = []) {
  if (!fs.existsSync(filePath)) {
    fwrite(filePath, defaultContent);
  }
}

/**
 * Sanitiza o input do usuário, permitindo apenas caracteres seguros.
 * Remove qualquer coisa que possa ser interpretada como comando shell.
 * @param {string} input
 * @returns {string} input sanitizado
 */
function sanitizeInput(input) {
  if (typeof input !== "string") throw new Error("Input must be a string");
  // permite apenas letras, números, pontos, hífens e dois-pontos (para IPs)
  const sanitized = input.replace(/[^a-zA-Z0-9.:-]/g, "");
  if (!sanitized) throw new Error("Invalid input after sanitization");
  return sanitized;
}

/**
 * Executa um comando no Windows CMD de forma segura.
 * @param {string} cmd - comando base (ex: "nslookup")
 * @param {string[]} args - argumentos do comando (ex: ["google.com"])
 * @returns {Promise<string>} - saída do comando
 */
async function shell(cmd, args = []) {
  // valida o comando base
  const cmdLower = cmd.toLowerCase();
  if (bloqueados.some((p) => cmdLower.includes(p))) {
    throw new Error(`This command is blocked for safety. 🚫`);
  }

  // sanitiza todos os argumentos
  const safeArgs = args.map((a) => sanitizeInput(a));

  return new Promise((resolve, reject) => {
    // monta o comando seguro
    const fullCmd = [cmd, ...safeArgs].join(" ");

    exec(fullCmd, { shell: "cmd.exe" }, (error, stdout, stderr) => {
      if (error) return reject(stderr || error.message);
      resolve(stdout || "Command executed with no output.");
    });
  });
}

/**
 * Obtém o endereço IP do cliente.
 *
 * @param {Object} req Requisição Express.
 * @returns {string} Endereço IP detectado.
 */
function getClientIp(req) {
    return (
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.socket?.remoteAddress ||
        req.connection?.remoteAddress ||
        "IP não detectado"
    );
}

module.exports = {
  getRandomInt,
  getRandomBin,
  getRandomHex,
  generateToken,
  validadeApiKey,
  unauthorized,
  forbidden,
  notfound,
  landingPage,
  formatDate,
  conversorSimEnao,
  sanitize,
  SanitizeXSS,
  serverTry,
  exposeFolders,
  exposePublicFolder,
  exposeLogsFolder,
  sanitizeNetworkInterfaces,
  fileExistAndCreate,
  shell,
  getClientIp,
};
