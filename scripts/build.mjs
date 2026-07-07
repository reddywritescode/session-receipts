import { cp, mkdir, writeFile } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await cp("bin", "dist/bin", { recursive: true });
await cp("src", "dist/src", { recursive: true });
await writeFile("dist/README.txt", "Session Receipts 0.1.0 build artifact\n");
console.log("build ok");
