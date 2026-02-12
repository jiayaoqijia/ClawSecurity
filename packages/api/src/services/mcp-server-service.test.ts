import { describe, it, expect, beforeEach } from "vitest";
import {
  registerServer,
  listServers,
  getServer,
  updateTrustLevel,
  auditServer,
  _resetForTesting,
} from "./mcp-server-service.js";

describe("mcp-server-service", () => {
  beforeEach(() => {
    _resetForTesting();
  });

  describe("registerServer", () => {
    it("registers a server and returns it with an ID", () => {
      const server = registerServer({
        name: "Test MCP",
        url: "https://mcp.example.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: ["tool_a"],
      });
      expect(server.id).toBeDefined();
      expect(server.name).toBe("Test MCP");
      expect(server.url).toBe("https://mcp.example.com");
      expect(server.trustLevel).toBe("unknown");
      expect(server.allowedTools).toEqual(["tool_a"]);
    });

    it("registers a trusted server", () => {
      const server = registerServer({
        name: "Trusted MCP",
        url: "https://trusted.example.com",
        verified: true,
        trustLevel: "trusted",
        allowedTools: [],
      });
      expect(server.verified).toBe(true);
      expect(server.trustLevel).toBe("trusted");
    });
  });

  describe("listServers", () => {
    it("returns all registered servers", () => {
      registerServer({
        name: "S1",
        url: "https://s1.example.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: [],
      });
      registerServer({
        name: "S2",
        url: "https://s2.example.com",
        verified: true,
        trustLevel: "verified",
        allowedTools: [],
      });
      const servers = listServers();
      expect(servers).toHaveLength(2);
    });

    it("returns empty list when none registered", () => {
      const servers = listServers();
      expect(servers).toHaveLength(0);
    });
  });

  describe("getServer", () => {
    it("gets a server by ID", () => {
      const created = registerServer({
        name: "Test",
        url: "https://test.example.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: [],
      });
      const found = getServer(created.id);
      expect(found).toBeDefined();
      expect(found!.name).toBe("Test");
    });

    it("returns undefined for non-existent ID", () => {
      const found = getServer("non-existent");
      expect(found).toBeUndefined();
    });
  });

  describe("updateTrustLevel", () => {
    it("updates trust level and verified flag", () => {
      const server = registerServer({
        name: "Test",
        url: "https://test.example.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: [],
      });
      const updated = updateTrustLevel(server.id, "trusted");
      expect(updated).toBeDefined();
      expect(updated!.trustLevel).toBe("trusted");
      expect(updated!.verified).toBe(true);
    });

    it("sets verified=false for blocked level", () => {
      const server = registerServer({
        name: "Bad",
        url: "https://bad.example.com",
        verified: true,
        trustLevel: "verified",
        allowedTools: [],
      });
      const updated = updateTrustLevel(server.id, "blocked");
      expect(updated!.trustLevel).toBe("blocked");
      expect(updated!.verified).toBe(false);
    });

    it("returns undefined for non-existent server", () => {
      const result = updateTrustLevel("non-existent", "trusted");
      expect(result).toBeUndefined();
    });
  });

  describe("auditServer", () => {
    it("sets lastAuditAt timestamp", () => {
      const server = registerServer({
        name: "Test",
        url: "https://test.example.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: [],
      });
      expect(server.lastAuditAt).toBeUndefined();
      const audited = auditServer(server.id);
      expect(audited).toBeDefined();
      expect(audited!.lastAuditAt).toBeInstanceOf(Date);
    });

    it("returns undefined for non-existent server", () => {
      const result = auditServer("non-existent");
      expect(result).toBeUndefined();
    });
  });
});
