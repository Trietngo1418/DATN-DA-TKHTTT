// Sinh kiểu API từ backend: xuất OpenAPI bằng CLI của backend (không cần server chạy),
// rồi openapi-typescript sinh `src/api/schema.d.ts`. Không viết tay interface API.
// Dùng: npm run gen:api
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const backend = join(web, "..", "backend");
const spec = join(web, "openapi.json");

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.error) {
    console.error(`Không chạy được ${cmd}: ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("uv", ["run", "python", "-m", "app.cli", "export-openapi", "--out", spec], backend);
const require = createRequire(import.meta.url);
const pkg = require.resolve("openapi-typescript/package.json");
const bin = join(dirname(pkg), require(pkg).bin["openapi-typescript"]);
run(process.execPath, [bin, spec, "-o", join(web, "src", "api", "schema.d.ts")], web);
