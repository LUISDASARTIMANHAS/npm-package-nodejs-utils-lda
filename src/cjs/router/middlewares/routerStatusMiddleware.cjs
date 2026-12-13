const express = require("express");
const { landingPage, sanitizeNetworkInterfaces } = require("../../utils.cjs");
const { log } = require("../../logger/index.cjs");
const { sendAPIError } = require("../exceptionAPI.cjs");
const os = require("os");
const { getCurrentDate, getUnixTimestampMs, getUnixTimestamp } = require("../../dateUtils.cjs");
const routerStatusDash = express.Router();

routerStatusDash.get("/", (req, res) => {
  log(`[SYSTEM] GET STATUS DASHBOARD: ${req.url}`);
  landingPage(res);
});

routerStatusDash.get("/status", (req, res) => {
  try {
    const rawInterfaces = os.networkInterfaces();

    res.json({
      uptime: process.uptime(),
      message: "OK",
      timestampISOString: getCurrentDate().toISOString(),
      timestampMs: getUnixTimestampMs(),
      timestampSeconds: getUnixTimestamp(),
      cpuUsage: os.loadavg(),
      memoryUsage: process.memoryUsage(),
      platform: os.platform(),
      cpuCores: os.cpus().length,
      totalMemoryGB: toGB(os.totalmem()),
      freeMemoryGB: toGB(os.freemem()),
      network: sanitizeNetworkInterfaces(rawInterfaces),
    });
  } catch (e) {
    return sendAPIError(res, 503, "ERROR");
  }
});

/**
 * Converte bytes para KB
 * @param {number} bytes
 * @return {string}
 */
function toKB(bytes) {
  return (bytes / 1024).toFixed(2);
}

/**
 * Converte bytes para MB
 * @param {number} bytes
 * @return {string}
 */
function toMB(bytes) {
  return (toKB(bytes) / 1024).toFixed(2);
}

/**
 * Converte bytes para GB
 * @param {number} bytes
 * @return {string}
 */
function toGB(bytes) {
  return (toMB(bytes) / 1024).toFixed(2);
}

function routerStatusMiddleware(mainRouter) {
  mainRouter.use("/", routerStatusDash);
  console.log("\n\t[npm-package-nodejs-utils-lda] [StatusDash] loaded!");
  return mainRouter;
}

module.exports = routerStatusMiddleware;
