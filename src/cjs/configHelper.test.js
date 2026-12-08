const fs = require("fs");
const os = require("os");
const path = require("path");

describe("checkConfigValue", () => {
  let originalDirectory;
  let tempDirectory;

  beforeEach(() => {
    originalDirectory = process.cwd();
    tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "lda-config-test-"));
    process.chdir(tempDirectory);
    jest.resetModules();
  });

  afterEach(() => {
    process.chdir(originalDirectory);
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  test("uses defaults from default-config.json when no value is supplied", () => {
    const { checkConfigValue, getConfig } = require("./configHelper.cjs");

    checkConfigValue("METHODS");

    expect(getConfig().METHODS).toBe("GET,HEAD,PUT,PATCH,POST,DELETE");
  });

  test("preserves explicitly supplied defaults", () => {
    const { checkConfigValue, getConfig } = require("./configHelper.cjs");

    checkConfigValue("METHODS", "GET,POST");

    expect(getConfig().METHODS).toBe("GET,POST");
  });

  test("reports keys that have no shared default", () => {
    const { checkConfigValue } = require("./configHelper.cjs");

    expect(() => checkConfigValue("missingDefault")).toThrow(
      'no default configured for "missingDefault"',
    );
  });
});
