const express = require("express");
const routerCheckHeaderMiddleware = express.Router();
const {
  validadeApiKey,
  SanitizeXSS,
  exposePublicFolder,
} = require("../../utils.cjs");
const { env } = require("process");
const dotenv = require("dotenv");
const { checkConfigValue, getConfig } = require("../../configHelper.cjs");
const { log } = require("../../logger/index.cjs");
const { httpForbidden } = require("../exceptionAPI.cjs");
const antiReplyMiddleware = require("../../security/antiReplay.cjs");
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
function getKeys() {
  // Chaves padrão usadas caso nenhuma seja encontrada no .env
  const defaultKeys = ["ROOT:keyBypass"];
  // Obter as entradas do objeto 'env'
  const environmentEntries = Object.entries(env);
  // Filtrar apenas as chaves que começam com 'KEY_'
  const keyEntries = environmentEntries.filter(([key, _]) =>
    key.startsWith("KEY_"),
  );
  // Extrair apenas os valores das chaves filtradas
  const extractedKeys = keyEntries.map(([_, value]) => value);

  // Verificar se há alguma chave extraída, senão retorna as padrão
  const finalKeys = extractedKeys.length > 0 ? extractedKeys : defaultKeys;

  return finalKeys;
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
