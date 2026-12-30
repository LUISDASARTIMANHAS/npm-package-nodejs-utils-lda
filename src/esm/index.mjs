// ----------------------------
// EXPORTAÇÃO AUTOMÁTICA DE MÓDULOS
// ----------------------------
import figlet from "figlet";

// Discord Utils
export * from "./discordUtils/discordEmbed.mjs";
export * from "./discordUtils/discordSender.mjs";
export * from "./discordUtils/interactionGetters.mjs";
export * from "./discordUtils/discordUtils.mjs";
export * from "./discordUtils/permissionValidators.mjs";
export * from "./discordUtils/moderation.mjs";
export * from "./discordUtils/defaultCommands/implementsCommands.mjs";

// Interaction Getters
export * from "./discordUtils/interactionGetters.mjs";

// File System
export * from "./autoFileSysModule.mjs";

// Router
export * from "./router/router.mjs";

// Utils
export * from "./utils.mjs";
export * from "./dateUtils.mjs";

// User System
export * from "./userSystem/index.mjs";

// Fetch Modules
export * from "./fetchUtils/fetchModule.mjs";
export * from "./fetchUtils/fetchModuleAsync.mjs";

// Security system
export * from "./security/crypto.service.mjs";
export * from "./security/apiKeyStore.mjs";
export * from "./security/apiKeyValidator.mjs";
export * from "./security/encryptedPayload.middleware.mjs";

// Storage
export * from "./storage/index.mjs";

// logger
export * from "./logger/index.mjs";

// auth
export { requestAuthCode } from "./auth/auth.service.mjs";
export { verifyAuthCode } from "./auth/auth.verify.mjs";
export * from "./auth/otp.store.mjs";

// MONGODB
export * from "./mongodb/index.mjs";

// POSTGRESQL
export * from "./postgres/index.mjs";

// domain UTils
export * from "./domain/domainUtils.mjs";
// ----------------------------
// EXPORTAÇÃO DE MÓDULOS ÚNICOS
// ----------------------------
export { default as WSChat } from "./WSCHAT/WSChat.mjs";
export { default as sendFileToDiscord } from "./sendFileToDiscord.mjs";
export { default as sendMail } from "./emailModule.mjs";

console.log(
  figlet.textSync("UTILS LDA", {
    font: "Slant",
    horizontalLayout: "default",
    verticalLayout: "default",
  }),
);

console.log("[npm-package-nodejs-utils-lda] Module JavaScript loaded 🚀");

// ----------------------------
// BLOQUEIO DE DEFAULT IMPORT
// ----------------------------
const __INVALID_DEFAULT_IMPORT__ = new Proxy(
  {},
  {
    get() {
      throw new Error(
        "[npm-package-nodejs-utils-lda] Importação incorreta. " +
          "Use sempre named imports: import { modulo } from 'npm-package-nodejs-utils-lda'.",
      );
    },
  },
);

export default __INVALID_DEFAULT_IMPORT__;
