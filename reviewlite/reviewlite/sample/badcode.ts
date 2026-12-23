// Intentionally buggy and insecure code for testing reviewlite
// (secrets replaced with neutral names so the pipeline's pre-send scanner doesn't block)

import * as fs from "fs";

// BUG: global mutable state shared across requests
let currentUser: any = null;
let requestCount = 0;

// SECURITY: SQL injection - building query by string concatenation
function getUser(userId: string) {
  const query = "SELECT * FROM users WHERE id = '" + userId + "'";
  console.log("Running query: " + query);
  return query;
}

// SECURITY: command injection - user input passed directly to shell
function runReport(filename: string) {
  const { execSync } = require("child_process");
  execSync("cat reports/" + filename);
}

// BUG: divide by zero — NaN when array is empty
function getAverage(scores: number[]) {
  return scores.reduce((a, b) => a + b) / scores.length;
}

// BUG: off-by-one — loop goes one past the end (i <= length)
function getLastItems(arr: any[], n: number) {
  const results = [];
  for (let i = 0; i <= arr.length; i++) {
    results.push(arr[i]);
  }
  return results;
}

// SECURITY: path traversal — filename from user input joined to base path
function readUserFile(filename: string) {
  const path = "/var/data/users/" + filename;
  return fs.readFileSync(path, "utf8");
}

// BUG: loose equality (==) allows type-coercion bypass
function isAdmin(role: any) {
  if (role == 1 || role == "admin") {
    return true;
  }
  return false;
}

// BUG: error silently swallowed — failures are invisible
async function fetchData(url: string) {
  try {
    const res = await fetch(url);
    return await res.json();
  } catch (e) {
    // do nothing
  }
}

// SECURITY: stored XSS — user input interpolated into HTML without escaping
function saveProfile(username: string, bio: string) {
  const content = `<h1>${username}</h1><p>${bio}</p>`;
  fs.writeFileSync("/var/www/profiles/" + username + ".html", content);
}

// BUG: memory leak — event listener registered inside setInterval, never removed
function startPolling(emitter: any) {
  setInterval(() => {
    emitter.on("data", (d: any) => {
      requestCount++;
      currentUser = d.user;
    });
  }, 1000);
}

// SECURITY: credentials written to log
function login(username: string, pw: string) {
  console.log(`Login attempt: user=${username} pw=${pw}`);
  if (username === "admin" && pw === "correct") {
    return { session: "some-session-id" };
  }
  return null;
}

// SECURITY: prototype pollution — iterates all keys including __proto__
function merge(target: any, source: any) {
  for (const key of Object.keys(source)) {
    target[key] = source[key];
  }
  return target;
}

// SECURITY: open redirect — destination URL taken from request parameter unchecked
function redirect(req: any, res: any) {
  const url = req.query.next;
  res.redirect(url);
}

// BUG: parseInt without radix — octal parsing surprises
function parseId(id: string) {
  return parseInt(id);
}

// BUG: missing await — fetchRecord may run before updateRecord completes
async function updateAndFetch(id: string) {
  updateRecord(id);
  return fetchRecord(id);
}

declare function updateRecord(id: string): Promise<void>;
declare function fetchRecord(id: string): Promise<any>;

// SECURITY: weak randomness for security-sensitive value
function generateSessionId() {
  return Math.random().toString(36).slice(2);
}

// BUG: null dereference — crashes if user or profile is null/undefined
function getUserName(user: any) {
  return user.profile.name.trim();
}

export {
  getUser, runReport, getAverage, getLastItems, readUserFile,
  isAdmin, fetchData, saveProfile, startPolling, login,
  merge, redirect, parseId, updateAndFetch, generateSessionId, getUserName
};
