import { Router } from "express";
import { landingPage, sanitizeNetworkInterfaces } from "../../utils.mjs";
import { log } from "../../logger/index.mjs";
import {
  networkInterfaces,
  loadavg,
  platform as _platform,
  cpus,
  totalmem,
  freemem,
} from "os";
import { httpServiceUnavailable } from "../exceptionAPI.mjs";
import { getCurrentDate, getUnixTimestamp, getUnixTimestampMs } from "../../dateUtils.mjs";
const routerStatusDash = Router();

routerStatusDash.get("/", (req, res) => {
  log(`[SYSTEM] GET STATUS DASHBOARD: ${req.url}`);
  landingPage(res);
});

routerStatusDash.get("/status", (req, res) => {
  try {
    const rawInterfaces = networkInterfaces();

    res.json({
      uptime: process.uptime(),
      message: "OK",
      timestampISOString: getCurrentDate().toISOString(),
      timestampMs: getUnixTimestampMs(),
      timestampSeconds: getUnixTimestamp(),
      cpuUsage: loadavg(),
      memoryUsage: process.memoryUsage(),
      platform: _platform(),
      cpuCores: cpus().length,
      totalMemoryGB: toGB(totalmem()),
      freeMemoryGB: toGB(freemem()),
      network: sanitizeNetworkInterfaces(rawInterfaces),
    });
  } catch (e) {
    httpServiceUnavailable(res, null, e);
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

export function routerStatusMiddleware(mainRouter) {
  mainRouter.use("/", routerStatusDash);
  console.log("\n\t[npm-package-nodejs-utils-lda] [StatusDash] loaded!");
  return mainRouter;
}

export default routerStatusMiddleware;
