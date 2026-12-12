import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { readFile } from "node:fs/promises";
import {
  clearStoredSession,
  restoreSession,
  storeSession
} from "../src/api.js";

const values = new Map();

globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  }
};

beforeEach(() => values.clear());

afterEach(() => values.clear());

test("restoreSession validates a stored token and restores the saved user", async () => {
  const user = { id: "user-1", name: "Test User", role: "member" };
  storeSession("valid-token", user);
  let validationCalls = 0;

  const restored = await restoreSession(async () => {
    validationCalls += 1;
  });

  assert.equal(validationCalls, 1);
  assert.deepEqual(restored, user);
});

test("restoreSession clears invalid or expired sessions", async () => {
  storeSession("invalid-token", { id: "user-1", name: "Test User", role: "member" });

  const restored = await restoreSession(async () => {
    throw new Error("Unauthorized");
  });

  assert.equal(restored, null);
  assert.equal(localStorage.getItem("taskflow_token"), null);
  assert.equal(localStorage.getItem("taskflow_user"), null);
});

test("clearStoredSession removes both token and user", () => {
  storeSession("token", { id: "user-1", name: "Test User", role: "member" });

  clearStoredSession();

  assert.equal(localStorage.getItem("taskflow_token"), null);
  assert.equal(localStorage.getItem("taskflow_user"), null);
});

test("restoreSession preserves the stored session when validation is unavailable", async () => {
  const user = { id: "user-1", name: "Test User", role: "member" };
  storeSession("valid-token", user);

  const restored = await restoreSession(async () => {
    const error = new Error("Network unavailable");
    error.response = undefined;
    throw error;
  });

  assert.deepEqual(restored, user);
  assert.equal(localStorage.getItem("taskflow_token"), "valid-token");
  assert.equal(localStorage.getItem("taskflow_user"), JSON.stringify(user));
});

test("restoreSession clears a locally expired token", async () => {
  const payload = Buffer.from(JSON.stringify({ id: "user-1", exp: 1 })).toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  storeSession(`header.${payload}.signature`, { id: "user-1", name: "Test User", role: "member" });

  const restored = await restoreSession(async () => {});

  assert.equal(restored, null);
  assert.equal(localStorage.getItem("taskflow_token"), null);
  assert.equal(localStorage.getItem("taskflow_user"), null);
});

test("App imports the default React JSX runtime binding", async () => {
  const source = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /import React,\s*\{\s*useEffect,\s*useState\s*\}\s*from ["']react["']/);
});
