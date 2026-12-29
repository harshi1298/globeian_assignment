module.exports = {
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  use: { channel: "chrome", headless: true },
};
