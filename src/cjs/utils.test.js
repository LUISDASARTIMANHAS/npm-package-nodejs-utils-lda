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
});
