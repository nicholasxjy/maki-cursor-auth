#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { startProxy, stopProxy } from "./cursor_proxy.mjs";

const CURSOR_REFRESH_URL = "https://api2.cursor.sh/auth/exchange_user_api_key";
const REFRESH_BUFFER_MS = 60 * 1000;
const TOKEN_FILE = process.env.MAKI_CURSOR_TOKEN_FILE;

if (!TOKEN_FILE) {
  console.error("MAKI_CURSOR_TOKEN_FILE is required");
  process.exit(1);
}

async function loadTokens() {
  const raw = await readFile(TOKEN_FILE, "utf8");
  return JSON.parse(raw);
}

async function saveTokens(tokens) {
  await mkdir(dirname(TOKEN_FILE), { recursive: true });
  await writeFile(TOKEN_FILE, `${JSON.stringify(tokens, null, 2)}\n`, { mode: 0o600 });
}

function tokenExpiresSoon(tokens) {
  return Date.now() + REFRESH_BUFFER_MS >= tokens.expires;
}

function tokenExpiry(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return Date.now() + 3600 * 1000;
    const payload = parts[1] + "=".repeat((4 - (parts[1].length % 4)) % 4);
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof decoded.exp === "number") return decoded.exp * 1000 - 5 * 60 * 1000;
  } catch {
  }
  return Date.now() + 3600 * 1000;
}

async function refreshTokens(tokens) {
  const response = await fetch(CURSOR_REFRESH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokens.refresh}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });

  if (!response.ok) {
    throw new Error(`Cursor token refresh failed: ${await response.text()}`);
  }

  const data = await response.json();
  const refreshed = {
    access: data.accessToken,
    refresh: data.refreshToken || tokens.refresh,
    expires: tokenExpiry(data.accessToken),
  };
  await saveTokens(refreshed);
  return refreshed;
}

async function accessToken() {
  let tokens = await loadTokens();
  if (!tokens.access || !tokens.refresh || !tokens.expires) {
    throw new Error("Cursor tokens are incomplete");
  }
  if (tokenExpiresSoon(tokens)) {
    tokens = await refreshTokens(tokens);
  }
  return tokens.access;
}

try {
  await accessToken();
  const port = await startProxy(accessToken);
  process.stdout.write(`${JSON.stringify({ port })}\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopProxy();
    process.exit(0);
  });
}
