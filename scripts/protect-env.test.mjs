import { describe, expect, it } from "vitest";

import { touchesEnvFile } from "./protect-env.mjs";

describe("touchesEnvFile", () => {
  it("blocks the file tools on .env, wherever it is", () => {
    expect(touchesEnvFile("Write", { file_path: "C:\\Users\\me\\accountable\\.env" })).toBe(true);
    expect(touchesEnvFile("Edit", { file_path: "/home/me/accountable/.env" })).toBe(true);
    expect(touchesEnvFile("MultiEdit", { file_path: "backend/.env" })).toBe(true);
    expect(touchesEnvFile("NotebookEdit", { notebook_path: ".env" })).toBe(true);
  });

  it("lets the file tools change other files, including .env.example", () => {
    expect(touchesEnvFile("Write", { file_path: "/home/me/accountable/.env.example" })).toBe(false);
    expect(touchesEnvFile("Edit", { file_path: "/home/me/accountable/.envrc" })).toBe(false);
    expect(touchesEnvFile("Edit", { file_path: "/home/me/accountable/backend/env.py" })).toBe(false);
  });

  it("blocks shell commands that name .env", () => {
    expect(touchesEnvFile("Bash", { command: "echo KEY=1 >> .env" })).toBe(true);
    expect(touchesEnvFile("Bash", { command: "sed -i 's/a/b/' ./.env" })).toBe(true);
    expect(touchesEnvFile("PowerShell", { command: "Set-Content -Path .\\.env -Value x" })).toBe(true);
    expect(touchesEnvFile("Bash", { command: 'rm "backend/.env"' })).toBe(true);
  });

  it("lets other shell commands run", () => {
    expect(touchesEnvFile("Bash", { command: "cp .env.example backend/settings.txt" })).toBe(false);
    expect(touchesEnvFile("Bash", { command: "node -e 'console.log(process.env.HOME)'" })).toBe(false);
    expect(touchesEnvFile("PowerShell", { command: "$env:ACCOUNTABLE_TEST_WORKERS = 2; npm test" })).toBe(false);
    expect(touchesEnvFile("Bash", { command: "uv run --no-sync pytest .venv" })).toBe(false);
  });

  it("leaves tools that change nothing alone", () => {
    expect(touchesEnvFile("Glob", { pattern: ".env" })).toBe(false);
  });
});
