import { createServer } from "vite";
import { spawn } from "node:child_process";
const api = spawn(process.execPath, ["dist/main.js"], {
  cwd: "backend",
  stdio: "inherit",
});
const web = await createServer({ root: "frontend" });
try {
  await web.listen();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const res = await fetch("http://127.0.0.1:5173/api/health").catch(
      () => null,
    );
    if (
      res?.ok &&
      (await res.json()).ok &&
      (await fetch("http://127.0.0.1:5173/track")).ok
    ) {
      console.log("Web and proxied API ready");
      break;
    }
    if (i === 39) throw Error("Startup failed");
  }
} finally {
  api.kill();
  await web.close();
}
