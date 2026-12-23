const express = require("express");
const routerCheckHeaderMiddleware = express.Router();
const {
  SanitizeXSS,
  exposePublicFolder,
} = require("../../utils.cjs");
const { validadeApiKey } = require("../../security/apiKeyValidator.cjs");
const { env } = require("process");
const dotenv = require("dotenv");
const { checkConfigValue, getConfig } = require("../../configHelper.cjs");
const { log } = require("../../logger/index.cjs");
const { httpForbidden } = require("../exceptionAPI.cjs");
const antiReplyMiddleware = require("../../security/antiReplay.cjs");
const { getApiKeys } = require("../../security/apiKeyStore.cjs");
const logPath = "authorization.txt";

// regras de negocio
// qualquer rota dentro de /api deve conter o cabecalho authorization, caso contrario retorna 403 forbidden

// qualquer rota fora de /api pode ser acessada sem o cabecalho authorization, mas se a rota estiver dentro do array config.requireValidKeyRoutes, entao deve conter o cabecalho authorization, caso contrario retorna 403 forbidden

// qualquer rota em requireValidKeyRoutes deve conter uma chave key valida e não apenas o cabecalho authorization, caso contrario retorna 403 forbidden

// Carregar variáveis de ambiente do arquivo .env
dotenv.config();

checkConfigValue("requireValidKeyRoutes");

// DEFAULT STATIC PUBLIC ITENS
exposePublicFolder(routerCheckHeaderMiddleware);

routerCheckHeaderMiddleware.all("/api/*name", (req, res, next) => {
  if (!req.headers["authorization"]) {
    return httpForbidden(
      res,
      "[npm-package-nodejs-utils-lda] [checkHeaderMiddleware] Autorização de acesso minima faltante para essa rota! Minimum access authorization is missing for this route!",
      { header: "authorization is required" },
    );
  }
  res.set("Content-Type", "application/json");
  next();
});

/**
 * Permite acessar arquivos individuais
 */
routerCheckHeaderMiddleware.all("/*name", (req, res, next) => {
  const requireValidKeyRoutesPresent = isRequireValidKeyRoutesRoute(req);

  if (requireValidKeyRoutesPresent) {
    return validadeApiKey(req, res, next, getKeys());
  }

  const origin = req.headers.referer || req.headers.referrer;
  const payload = JSON.stringify(req.body, null, 2);

  log("-------------------------", logPath);
  log(`SYSTEM <CHECK> <GET>: ${req.url}`, logPath);
  log(`SYSTEM <ORIGEN>: ${origin}`, logPath);
  log(`SYSTEM <PAYLOAD>: ${payload}`, logPath, 1000);
  log(`SYSTEM <HEADERS>: ${JSON.stringify(req.headers)}`, logPath, 2000);
  log(
    `SYSTEM <REQUIRED VALID KEY>: ${requireValidKeyRoutesPresent}, change in config.requireValidKeyRoutes`,
    logPath,
  );

  SanitizeXSS(req.body);
  next();
});

function isRequireValidKeyRoutesRoute(req) {
  const configs = getConfig();
  const arrayRequireValidKeyRoutes = configs.requireValidKeyRoutes || [];
  return arrayRequireValidKeyRoutes.some((route) => {
    // Trata rotas com curingas
    const regex = new RegExp(`^${route.replace(/\*/g, ".*")}$`);
    return regex.test(req.path);
  });
}
function getKeys(options = {}) {
  // Chaves padrão usadas caso nenhuma seja encontrada no key.bin ou no .env
  const defaultKeys = ["ROOT:keyBypass"];
  // Carrega dinamicamente as chaves cadastradas no arquivo key.bin criptografado
  const storedKeys = getApiKeys(options);
  // Mantém compatibilidade com chaves KEY_* definidas no .env
  const envKeys = Object.entries(env)
    .filter(([key]) => key.startsWith("KEY_"))
    .map(([, value]) => value)
    .filter(Boolean);

  const combinedKeys = [...storedKeys, ...envKeys];
  const fallback = combinedKeys.length === 0;
  const result = fallback ? defaultKeys : combinedKeys;

  Object.defineProperty(result, "_debugOrigin", {
    value: {
      storedKeys: storedKeys.length,
      envKeys: envKeys.length,
      fallback,
    },
    enumerable: false,
  });

  return result;
}

function checkHeaderMiddleware(app) {
  antiReplyMiddleware(app); // 🔥 primeiro (segurança)
  app.use(routerCheckHeaderMiddleware); // depois auth
  console.log(
    "\n\t[npm-package-nodejs-utils-lda] [checkHeaderMiddleware] loaded!",
  );
  return app;
}

module.exports = checkHeaderMiddleware;
