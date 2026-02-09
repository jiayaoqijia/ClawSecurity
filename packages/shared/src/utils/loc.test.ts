import { describe, expect, it } from "vitest";
import { countMeaningfulLoc } from "./loc.js";

describe("countMeaningfulLoc", () => {
  it("counts added lines in a normal fix", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,5 +1,7 @@
 const express = require('express');
 const app = express();
-app.get('/user', (req, res) => {
-  res.send(req.query.name);
+app.get('/user', (req, res) => {
+  const name = sanitize(req.query.name);
+  res.send(name);
 });`;

    expect(countMeaningfulLoc(diff)).toBe(3);
  });

  it("skips comment-only additions", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,3 +1,6 @@
 const x = 1;
+// This is a comment
+/* Block comment */
+* continuation
 const y = 2;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("skips blank line additions", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,2 +1,5 @@
 const x = 1;
+
+
+
 const y = 2;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("skips import-only additions", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,2 +1,4 @@
+import { sanitize } from 'sanitize';
+from os import path
 const x = sanitize(input);
 const y = 2;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("counts mixed meaningful and non-meaningful lines correctly", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,3 +1,8 @@
+import { validate } from 'validator';
+// Validate input before use
+
+const cleaned = validate(input);
+if (!cleaned) throw new Error('invalid');
 const x = 1;
 const y = 2;`;

    // Only "const cleaned..." and "if (!cleaned)..." are meaningful
    expect(countMeaningfulLoc(diff)).toBe(2);
  });

  it("skips hash comments (Python style)", () => {
    const diff = `--- a/app.py
+++ b/app.py
@@ -1,2 +1,4 @@
+# This is a Python comment
+  # Indented comment
 x = 1
 y = 2`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("returns 0 for empty diff", () => {
    expect(countMeaningfulLoc("")).toBe(0);
  });

  it("returns 0 for diff with only removed lines", () => {
    const diff = `--- a/app.ts
+++ b/app.ts
@@ -1,3 +1,1 @@
-const x = 1;
-const y = 2;
 const z = 3;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("counts single added code line", () => {
    const diff = `--- a/file.ts
+++ b/file.ts
@@ -1,2 +1,3 @@
 const x = 1;
+const y = x + 1;
 const z = 3;`;

    expect(countMeaningfulLoc(diff)).toBe(1);
  });

  it("does not count +++ header as added line", () => {
    const diff = `--- a/file.ts
+++ b/file.ts
@@ -1,2 +1,2 @@
 const x = 1;
 const z = 3;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("handles whitespace-only added lines", () => {
    const diff = `--- a/file.ts
+++ b/file.ts
@@ -1,2 +1,4 @@
 const x = 1;
+
+\t
 const z = 3;`;

    expect(countMeaningfulLoc(diff)).toBe(0);
  });

  it("counts lines with code after comments on different lines", () => {
    const diff = `--- a/file.ts
+++ b/file.ts
@@ -1,2 +1,5 @@
 const x = 1;
+// comment
+const y = sanitize(x);
+return y;
 const z = 3;`;

    expect(countMeaningfulLoc(diff)).toBe(2);
  });
});
