const { validadeApiKey } = require("./utils.cjs");

function createMockRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("validadeApiKey", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("returns 400 Bad Request when authorization header is missing or empty", () => {
    const resMissing = createMockRes();
    const nextMissing = jest.fn();
    validadeApiKey({ headers: {} }, resMissing, nextMissing, ["valid-key"]);
    expect(resMissing.statusCode).toBe(400);
    expect(nextMissing).not.toHaveBeenCalled();

    const resEmpty = createMockRes();
    const nextEmpty = jest.fn();
    validadeApiKey({ headers: { authorization: "   " } }, resEmpty, nextEmpty, [
      "valid-key",
    ]);
    expect(resEmpty.statusCode).toBe(400);
    expect(nextEmpty).not.toHaveBeenCalled();
  });

  test("returns 401 Unauthorized when the API key does not exist", () => {
    const res = createMockRes();
    const next = jest.fn();
    validadeApiKey(
      { headers: { authorization: "unknown-key" } },
      res,
      next,
      ["valid-key"],
    );
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 403 Forbidden when the API key exists but lacks access", () => {
    const resOptions = createMockRes();
    const nextOptions = jest.fn();
    validadeApiKey(
      { headers: { authorization: "valid-key" } },
      resOptions,
      nextOptions,
      ["valid-key"],
      { hasAccess: false },
    );
    expect(resOptions.statusCode).toBe(403);
    expect(nextOptions).not.toHaveBeenCalled();

    const resAllowedKeys = createMockRes();
    const nextAllowedKeys = jest.fn();
    validadeApiKey(
      { headers: { authorization: "valid-key" } },
      resAllowedKeys,
      nextAllowedKeys,
      ["valid-key", "admin-key"],
      { allowedKeys: ["admin-key"] },
    );
    expect(resAllowedKeys.statusCode).toBe(403);
    expect(nextAllowedKeys).not.toHaveBeenCalled();

    const resObjectKey = createMockRes();
    const nextObjectKey = jest.fn();
    validadeApiKey(
      { headers: { authorization: "valid-key" }, path: "/admin" },
      resObjectKey,
      nextObjectKey,
      [{ key: "valid-key", allowedRoutes: ["/public/*"] }],
    );
    expect(resObjectKey.statusCode).toBe(403);
    expect(nextObjectKey).not.toHaveBeenCalled();
  });

  test("calls next() when the API key exists and has access", () => {
    const res = createMockRes();
    const next = jest.fn();
    validadeApiKey(
      { headers: { authorization: "valid-key" } },
      res,
      next,
      ["valid-key"],
    );
    expect(res.statusCode).toBeNull();
    expect(next).toHaveBeenCalledTimes(1);
  });

  test("logs validation details natively without exposing the token value", () => {
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const secretToken = "Bearer 1234567890abcdef";

    validadeApiKey(
      { method: "GET", originalUrl: "/api/account", path: "/api/account", headers: { authorization: secretToken } },
      createMockRes(),
      jest.fn(),
      [{ key: secretToken, id: "k1", allowedRoutes: ["/public/*"] }],
      { debugOrigin: { storedKeys: 1, envKeys: 2, fallback: false } },
    );

    const errorOutput = errorSpy.mock.calls.map((c) => c[0]).join("\n");
    expect(errorOutput).toContain("[validadeApiKey]");
    expect(errorOutput).toMatch(/status\s+\|\s+403/);
    expect(errorOutput).toMatch(/header\s+\|\s+<PRESENTE>/);
    expect(errorOutput).toMatch(/storedKeys\s+\|\s+1/);
    expect(errorOutput).toMatch(/envKeys\s+\|\s+2/);
    expect(errorOutput).toMatch(/fallback\s+\|\s+false/);
    expect(errorOutput).toMatch(/motivo\s+\|\s+route_not_allowed/);
    expect(errorOutput).not.toContain(secretToken);
    expect(errorOutput).not.toContain("1234567890abcdef");

    validadeApiKey(
      { method: "GET", originalUrl: "/public/ok", path: "/public/ok", headers: { authorization: secretToken } },
      createMockRes(),
      jest.fn(),
      [{ key: secretToken, id: "k1", allowedRoutes: ["/public/*"] }],
    );

    const logOutput = logSpy.mock.calls.map((c) => c[0]).join("\n");
    expect(logOutput).toContain("[validadeApiKey]");
    expect(logOutput).toMatch(/status\s+\|\s+200\/NEXT/);
    expect(logOutput).toMatch(/motivo\s+\|\s+OK/);
    expect(logOutput).not.toContain(secretToken);
    expect(logOutput).not.toContain("1234567890abcdef");
  });

  test("allows base route without trailing slash when allowedRoutes ends with /*", () => {
    const allowedRoutes = ["/api/account/*", "/api/orders/*"];
    const keys = [{ key: "valid-key", allowedRoutes }];

    for (const allowedPath of [
      "/api/account",
      "/api/account/",
      "/api/account/profile",
      "/api/orders",
      "/api/orders/123",
    ]) {
      const res = createMockRes();
      const next = jest.fn();
      validadeApiKey(
        { headers: { authorization: "valid-key" }, path: allowedPath },
        res,
        next,
        keys,
      );
      expect(res.statusCode).toBeNull();
      expect(next).toHaveBeenCalledTimes(1);
    }

    for (const deniedPath of ["/api/accounts", "/api/account-v2", "/api/users"]) {
      const res = createMockRes();
      const next = jest.fn();
      validadeApiKey(
        { headers: { authorization: "valid-key" }, path: deniedPath },
        res,
        next,
        keys,
      );
      expect(res.statusCode).toBe(403);
      expect(next).not.toHaveBeenCalled();
    }
  });
});
