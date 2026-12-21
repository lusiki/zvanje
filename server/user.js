"use strict";

const { createAccounts } = require("./accounts");

async function main() {
  const [action, name] = process.argv.slice(2);
  if (process.argv.length !== 4 || !["add", "reset"].includes(action) || process.stdin.isTTY)
    throw new Error("Pipe one password line into node server/user.js <add|reset> <username>.");
  const accounts = createAccounts({ dataDir: process.env.ZVANJE_DATA_DIR });
  process.stdin.setEncoding("utf8");
  let input = "";
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 514) throw new Error("Password too long.");
  }
  const password = input.replace(/\r?\n$/, "");
  await accounts.provision(name, password, { reset: action === "reset" });
  console.log(action === "add" ? "Account created." : "Password reset. Sessions revoked.");
}

main().catch(error => {
  if (error.code === "EEXIST") console.error("Account already exists.");
  else if (error.code === "ENOENT") console.error("Account not found.");
  else console.error(error.message);
  process.exitCode = 1;
});
