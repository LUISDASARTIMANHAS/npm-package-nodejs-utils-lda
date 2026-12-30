const fs = require("fs");
const os = require("os");
const path = require("path");
const express = require("express");

const {
  generateApiKey,
  registerApiKey,
  getApiKeys,
  findApiKey,
  getUserApiKeys,
  validateStoredApiKey,
  updateApiKey,
  revokeApiKey,
  deleteApiKey,
  ApiKeyStoreDecryptionError,
} = require("./apiKeyStore.cjs");
const { validadeApiKey } = require("../utils.cjs");

function createTempStoreOptions() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lda-keystore-"));
  return {
    dir,
    options: {
      filePath: path.join(dir, "key.bin"),
      masterKeyPath: path.join(dir, "key-store.key"),
    },
  };
}

function createMockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe("apiKeyStore (encrypted key.bin)", () => {
  const tempDirs = [];

  afterEach(() => {
    jest.restoreAllMocks();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("registers and encrypts keys in key.bin without storing plaintext", () => {
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    const record = registerApiKey(
      {
        key: "lda_super_secret_token_123",
        userId: "user-1",
        label: "main-token",
        allowedRoutes: ["/api/users/*"],
      },
      options,
    );

    expect(record.key).toBe("lda_super_secret_token_123");
    expect(record.userId).toBe("user-1");
    expect(record.active).toBe(true);
    expect(fs.existsSync(options.filePath)).toBe(true);

    const rawFile = fs.readFileSync(options.filePath);
    expect(rawFile.subarray(0, 4).toString("ascii")).toBe("KBIN");
    expect(rawFile.toString("utf8")).not.toContain("lda_super_secret_token_123");

    const found = findApiKey("lda_super_secret_token_123", options);
    expect(found).not.toBeNull();
    expect(found.userId).toBe("user-1");
    expect(getUserApiKeys("user-1", options)).toHaveLength(1);
  });

  test("reports a wrong master key without exposing the crypto runtime error", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    registerApiKey({ userId: "user-1" }, { ...options, secret: "master-key-a" });

    let decryptionError;
    try {
      getApiKeys({ ...options, secret: "master-key-b" });
    } catch (error) {
      decryptionError = error;
    }

    expect(decryptionError).toBeInstanceOf(ApiKeyStoreDecryptionError);
    expect(decryptionError.code).toBe("ERR_API_KEY_STORE_DECRYPTION");
    expect(decryptionError.message).toMatch(/chave mestra.*incorreta/i);
    expect(decryptionError.message).not.toContain("Unsupported state or unable to authenticate data");
  });

  test("does not generate a replacement master key when key.bin already exists", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    registerApiKey({ userId: "user-1" }, options);
    fs.unlinkSync(options.masterKeyPath);

    let decryptionError;
    try {
      getApiKeys(options);
    } catch (error) {
      decryptionError = error;
    }

    expect(decryptionError).toBeInstanceOf(ApiKeyStoreDecryptionError);
    expect(decryptionError.code).toBe("ERR_API_KEY_STORE_DECRYPTION");
    expect(fs.existsSync(options.masterKeyPath)).toBe(false);
  });

  test("auto-generates key when omitted and rejects duplicates", () => {
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    const created = registerApiKey({ userId: "u-2" }, options);
    expect(created.key.startsWith("lda_")).toBe(true);

    expect(() => registerApiKey({ key: created.key }, options)).toThrow(
      "API key já cadastrada",
    );

    const generated = generateApiKey("usr_");
    expect(generated.startsWith("usr_")).toBe(true);
  });

  test("supports validation, update, revocation, expiration, and deletion", () => {
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    const created = registerApiKey({ userId: "u-3", label: "v1" }, options);
    expect(validateStoredApiKey(created.key, options).valid).toBe(true);

    const updated = updateApiKey(
      created.id,
      { label: "v2", allowedRoutes: ["/api/account/*"] },
      options,
    );
    expect(updated.label).toBe("v2");
    expect(updated.allowedRoutes).toEqual(["/api/account/*"]);

    revokeApiKey(created.key, options);
    const revokedCheck = validateStoredApiKey(created.key, options);
    expect(revokedCheck.valid).toBe(false);
    expect(revokedCheck.reason).toBe("revoked");

    const expired = registerApiKey(
      { userId: "u-4", expiresAt: Date.now() - 1000 },
      options,
    );
    const expiredCheck = validateStoredApiKey(expired.key, options);
    expect(expiredCheck.valid).toBe(false);
    expect(expiredCheck.reason).toBe("expired");

    expect(deleteApiKey(created.id, options)).toBe(true);
    expect(findApiKey(created.key, options)).toBeNull();
  });

  test("validadeApiKey enforces key.bin records, routes, expiration, and attaches req.apiKey", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    const activeKey = registerApiKey(
      {
        userId: "user-42",
        label: "account-api",
        allowedRoutes: ["/api/users/*"],
      },
      options,
    );
    const expiredKey = registerApiKey(
      {
        userId: "user-99",
        expiresAt: Date.now() - 5000,
      },
      options,
    );

    const keys = getApiKeys(options);

    const reqAllowed = {
      headers: { authorization: activeKey.key },
      path: "/api/users/profile",
    };
    const resAllowed = createMockRes();
    const nextAllowed = jest.fn();
    validadeApiKey(reqAllowed, resAllowed, nextAllowed, keys);
    expect(nextAllowed).toHaveBeenCalledTimes(1);
    expect(reqAllowed.apiKey).toMatchObject({
      id: activeKey.id,
      userId: "user-42",
      label: "account-api",
    });

    const reqDeniedRoute = {
      headers: { authorization: activeKey.key },
      path: "/api/admin/panel",
    };
    const resDeniedRoute = createMockRes();
    const nextDeniedRoute = jest.fn();
    validadeApiKey(reqDeniedRoute, resDeniedRoute, nextDeniedRoute, keys);
    expect(resDeniedRoute.statusCode).toBe(403);
    expect(nextDeniedRoute).not.toHaveBeenCalled();

    const reqExpired = {
      headers: { authorization: expiredKey.key },
      path: "/api/users/profile",
    };
    const resExpired = createMockRes();
    const nextExpired = jest.fn();
    validadeApiKey(reqExpired, resExpired, nextExpired, keys);
    expect(resExpired.statusCode).toBe(403);
    expect(nextExpired).not.toHaveBeenCalled();
  });

  test("checkHeaderMiddleware picks up newly registered key.bin keys without restart", () => {
    const { dir, options } = createTempStoreOptions();
    tempDirs.push(dir);

    const prevPath = process.env.KEY_STORE_PATH;
    const prevSecret = process.env.KEY_STORE_SECRET;
    process.env.KEY_STORE_PATH = options.filePath;
    process.env.KEY_STORE_SECRET = "test-secret-for-middleware";

    try {
      jest.useFakeTimers();
      jest.spyOn(console, "log").mockImplementation(() => {});
      jest.spyOn(console, "error").mockImplementation(() => {});

      const checkHeaderMiddleware = require("../router/middlewares/checkHeaderMiddleware.cjs");
      const app = express();
      checkHeaderMiddleware(app);

      // Cadastra uma nova key DEPOIS de o middleware já ter sido carregado
      const newKey = registerApiKey({
        userId: "user-hot-reload",
        allowedRoutes: ["/api/users/*"],
      });

      const keys = getApiKeys();
      const req = {
        headers: { authorization: newKey.key },
        path: "/api/users/me",
      };
      const res = createMockRes();
      const next = jest.fn();

      validadeApiKey(req, res, next, keys);
      expect(next).toHaveBeenCalledTimes(1);
      expect(req.apiKey.userId).toBe("user-hot-reload");
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
      if (prevPath === undefined) delete process.env.KEY_STORE_PATH;
      else process.env.KEY_STORE_PATH = prevPath;

      if (prevSecret === undefined) delete process.env.KEY_STORE_SECRET;
      else process.env.KEY_STORE_SECRET = prevSecret;
    }
  });
});
