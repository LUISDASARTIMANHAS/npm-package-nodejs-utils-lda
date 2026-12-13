let mockAntiReplayHandler;

jest.useFakeTimers();

jest.mock("express", () => ({
  Router: () => ({
    all: (_path, handler) => {
      mockAntiReplayHandler = handler;
    },
  }),
}));

jest.mock("../logger/index.cjs", () => ({
  log: jest.fn(),
  logError: jest.fn(),
}));

require("./antiReplay.cjs");

const NOW = new Date("2026-12-13T19:00:00.000Z").getTime();

describe("anti-replay timestamp diagnostics", () => {
  beforeEach(() => {
    jest.setSystemTime(NOW);
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  test.each([
    ["cliente_atrasado", NOW - 31000],
    ["cliente_adiantado", NOW + 31000],
  ])("returns timestamp details when %s", (direction, requestTimestamp) => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockAntiReplayHandler(
      {
        headers: {
          "x-nonce": `nonce-${direction}`,
          "x-timestamp": String(requestTimestamp),
        },
        ip: "127.0.0.1",
        originalUrl: "/api/test",
      },
      res,
      jest.fn(),
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: "Timestamp expirado",
      details: {
        direction,
        differenceMs: 31000,
        limitMs: 30000,
        receivedTimestampMs: requestTimestamp,
        timestampISOString: "2026-12-13T19:00:00.000Z",
        timestampMs: NOW,
        timestampSeconds: Math.floor(NOW / 1000),
      },
    });
  });
});
