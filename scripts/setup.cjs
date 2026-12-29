const fs=require("node:fs"), crypto=require("node:crypto")
process.chdir("backend")
if(!fs.existsSync(".env"))fs.writeFileSync(".env",fs.readFileSync(".env.example","utf8").replace("JWT_SECRET=","JWT_SECRET="+crypto.randomBytes(48).toString("hex")),{mode:0o600})
