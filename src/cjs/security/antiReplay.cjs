const express = require("express");
const { logError, log } = require("../logger/index.cjs");
const {
  httpBadRequest,
  httpUnauthorized,
} = require("../router/exceptionAPI.cjs");
const { getCurrentDate } = require("../dateUtils.cjs");
const routerAntiReplyMiddleware = express.Router();
const logPath = "securityAntiReply.log";
const recentNonces = new Map();

/**
 * Tempo máximo aceito entre cliente e servidor
 * @type {number}
 */
const TIME_LIMIT_MS = 30000;

/**
 * Intervalo de limpeza
 * @type {number}
 */
const CLEANUP_INTERVAL_MS = 10000;

/**
 * Limpeza automática de nonces expirados
 */
setInterval(() => {
  const now = Date.now();

  for (const [nonce, timestamp] of recentNonces.entries()) {
    if (now - timestamp > TIME_LIMIT_MS) {
      recentNonces.delete(nonce);
    }
  }
}, CLEANUP_INTERVAL_MS);

/**
 * @function antiReplayHandler
 * @description Handler interno de validação anti-replay
 *
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 * @returns {void}
 */
function antiReplayHandler(req, res, next) {
  const nonce = req.headers["x-nonce"];
  const timestampRaw = req.headers["x-timestamp"];
  const timestamp = Number(timestampRaw);

  const originIP = req.ip || "N/A";
  const originUrl = req.originalUrl;

  /* ===== 1. Validação de presença ===== */

  if (!nonce || !timestampRaw) {
    return httpBadRequest(res, "Headers obrigatórios ausentes.", {
      required_headers: {
        "x-nonce": "string (único por requisição)",
        "x-timestamp": "number (ms)",
      },
    });
  }

  if (!Number.isFinite(timestamp)) {
    return httpBadRequest(res, null, "x-timestamp inválido.");
  }

  /* ===== 2. Validação de tempo ===== */

  const serverDate = getCurrentDate();
  const timestampMs = serverDate.getTime();
  const offsetMs = timestampMs - timestamp;
  const diff = Math.abs(offsetMs);

  if (diff > TIME_LIMIT_MS) {
    const direction =
      offsetMs > 0 ? "cliente_atrasado" : "cliente_adiantado";
    const timestampSeconds = Math.floor(timestampMs / 1000);
    const details = {
      direction,
      differenceMs: diff,
      limitMs: TIME_LIMIT_MS,
      receivedTimestampMs: timestamp,
      timestampISOString: serverDate.toISOString(),
      timestampMs,
      timestampSeconds,
    };

    log(
      `[ANTI-REPLAY WARN] Timestamp ${direction} (${diff}ms). Origem: ${originIP} em ${originUrl}`,
      logPath,
    );

    return httpUnauthorized(res, "Timestamp expirado", details);
  }

  /* ===== 3. Replay attack ===== */

  if (recentNonces.has(nonce)) {
    logError(
      `[ANTI-REPLAY ALERT] Nonce reutilizado: ${nonce}. Origem: ${originIP} em ${originUrl}`,
      logPath,
    );

    return httpUnauthorized(
      res,
      "Replay attack detectado.",
      "Nonce já utilizado recentemente.",
    );
  }

  /* ===== 4. Armazenamento */

  recentNonces.set(nonce, timestamp);

  next();
}

/**
 * 🔒 Aplica proteção automaticamente em TODAS rotas /api/*
 */
routerAntiReplyMiddleware.all("/api/*name", antiReplayHandler);

function antiReplyMiddleware(app) {
  app.use(routerAntiReplyMiddleware);
  console.log(
    "\n\t[npm-package-nodejs-utils-lda] [antiReplyMiddleware] loaded!",
  );
  return app;
}

module.exports = antiReplyMiddleware;
