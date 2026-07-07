#!/usr/bin/env node
import { runCli } from "../src/runtime.mjs";

runCli(process.argv.slice(2), {
  cwd: process.cwd(),
  stdout: process.stdout,
  stderr: process.stderr
}).then((code) => {
  process.exitCode = code;
}).catch((error) => {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
});
