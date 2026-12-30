import { createServer } from "vite";
import { spawn } from "node:child_process";
const api = spawn(process.execPath, ["dist/main.js"], {
  cwd: "backend",
  stdio: "inherit",
});
const web = await createServer({ root: "frontend" });
try {
  await web.listen();
  // Wait for Nest before asking Vite to proxy the first request.
  for (let i = 0; i < 40; i++) {
    if (api.exitCode !== null) throw Error("API exited during startup");
    const ready = await fetch("http://127.0.0.1:3000/api/health").catch(
      () => null,
    );
    if (ready?.ok) break;
    if (i === 39) throw Error("API did not start within 10 seconds");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const health = await fetch("http://127.0.0.1:5173/api/health");
  if (!health.ok || !(await health.json()).ok) throw Error("API proxy failed");
  const tracking = await fetch("http://127.0.0.1:5173/track");
  if (!tracking.ok) throw Error("Tracking page failed");
  console.log("Web and proxied API ready");
} finally {
  api.kill();
  await web.close();
}
