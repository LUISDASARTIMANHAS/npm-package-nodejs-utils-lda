const fs = require("fs");
const os = require("os");
const path = require("path");

describe("seoTagsMiddleware", () => {
  let originalDirectory;
  let tempDirectory;

  beforeEach(() => {
    originalDirectory = process.cwd();
    tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "lda-seo-test-"));
    process.chdir(tempDirectory);
    jest.resetModules();
  });

  afterEach(() => {
    process.chdir(originalDirectory);
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  function createMiddleware() {
    const app = {
      use(handler) {
        this.handler = handler;
      },
    };
    const middleware = require("./seoTagsMiddleware.cjs");
    middleware(app);
    return app.handler;
  }

  test("sets configured metadata headers and the request URL", () => {
    const middleware = createMiddleware();
    const { getConfig, saveConfig } = require("../../configHelper.cjs");
    const config = getConfig();
    config.seo.title = "Configured title";
    config.seo.description = "Configured description";
    config.seo.image = "https://example.com/image.png";
    saveConfig(config);

    const headers = {};
    let nextCalled = false;

    middleware(
      { originalUrl: "/articles/example?lang=pt" },
      { set: (name, value) => (headers[name] = value) },
      () => {
        nextCalled = true;
      },
    );

    expect(headers.title).toBe("Configured title");
    expect(headers.description).toBe("Configured description");
    expect(headers.url).toBe("/articles/example?lang=pt");
    expect(JSON.parse(headers.seoTags)).toEqual({
      title: "Configured title",
      description: "Configured description",
      "og:title": "Configured title",
      "og:description": "Configured description",
      "og:image": "https://example.com/image.png",
      "og:url": "/articles/example?lang=pt",
    });
    expect(nextCalled).toBe(true);
  });

  test("skips metadata headers when disabled in config", () => {
    const middleware = createMiddleware();
    const { getConfig, saveConfig } = require("../../configHelper.cjs");
    const config = getConfig();
    config.seo.enabled = false;
    saveConfig(config);

    let nextCalled = false;

    middleware(
      { originalUrl: "/" },
      { set: jest.fn() },
      () => {
        nextCalled = true;
      },
    );

    expect(nextCalled).toBe(true);
  });
});
