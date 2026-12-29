const fs = require("node:fs"),
  crypto = require("node:crypto");
if (process.env.NODE_ENV === "production" || process.env.DATABASE_URL)
  throw Error(
    "Local setup requires development mode and no inherited DATABASE_URL",
  );
process.chdir("backend");
if (!fs.existsSync(".env"))
  fs.writeFileSync(
    ".env",
    fs
      .readFileSync(".env.example", "utf8")
      .replace(
        "JWT_SECRET=",
        "JWT_SECRET=" + crypto.randomBytes(48).toString("hex"),
      ),
    { mode: 0o600 },
  );
if (
  !/^DATABASE_URL=file:\.\/paper\.db\s*$/m.test(fs.readFileSync(".env", "utf8"))
)
  throw Error("Setup is for the local demo database only");
const { execFileSync } = require("node:child_process");
const run = (bin, ...args) =>
  execFileSync(
    process.execPath,
    [require("node:path").resolve("../node_modules", bin), ...args],
    { stdio: "inherit" },
  );
fs.closeSync(fs.openSync("prisma/paper.db", "a"));
run("prisma/build/index.js", "generate");
run("prisma/build/index.js", "migrate", "deploy");
run("ts-node/dist/bin.js", "src/seed.ts");
