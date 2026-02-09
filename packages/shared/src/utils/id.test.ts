import { describe, it, expect } from "vitest";
import { generateId } from "./id.js";

describe("generateId", () => {
  it("returns a string", () => {
    const id = generateId();
    expect(typeof id).toBe("string");
  });

  it("returns a valid UUID format (8-4-4-4-12 hex pattern)", () => {
    const id = generateId();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    expect(id).toMatch(uuidRegex);
  });

  it("generates unique IDs across 100 calls", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(generateId());
    }
    expect(ids.size).toBe(100);
  });

  it("returns a non-empty string", () => {
    const id = generateId();
    expect(id.length).toBeGreaterThan(0);
  });

  it("has consistent length of 36 characters", () => {
    for (let i = 0; i < 10; i++) {
      expect(generateId()).toHaveLength(36);
    }
  });

  it("returns a UUID v4 (version nibble is 4)", () => {
    const id = generateId();
    // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    expect(id[14]).toBe("4");
  });

  it("contains only valid hex characters and dashes", () => {
    const id = generateId();
    expect(id).toMatch(/^[0-9a-f-]+$/);
  });

  it("has dashes at positions 8, 13, 18, 23", () => {
    const id = generateId();
    expect(id[8]).toBe("-");
    expect(id[13]).toBe("-");
    expect(id[18]).toBe("-");
    expect(id[23]).toBe("-");
  });
});
