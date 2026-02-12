"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Shield,
  Plus,
  Trash2,
  Pencil,
  Copy,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

/** Rail type inspired by NeMo Guardrails. */
type PolicyRailType = "input" | "output" | "execution" | "network" | "filesystem";

/** Condition field for policy matching. */
type PolicyConditionField =
  | "event_type" | "severity" | "process_name" | "file_path"
  | "network_dest" | "content_match" | "risk_score" | "tool_name"
  | "agent_id" | "mcp_server";

/** Condition operator. */
type PolicyConditionOperator =
  | "equals" | "contains" | "matches" | "gt" | "lt" | "in" | "not_in";

interface PolicyCondition {
  field: PolicyConditionField;
  operator: PolicyConditionOperator;
  value: string | number | string[];
}

/** Action types for policy responses. */
type PolicyActionType =
  | "log" | "notify" | "alert" | "suspend" | "kill"
  | "quarantine" | "block_network" | "webhook" | "sanitize" | "rate_limit";

interface PolicyAction {
  type: PolicyActionType;
  config?: Record<string, unknown>;
}

/** OWASP Agentic Top 10 risk IDs and labels. */
const OWASP_RISKS = [
  { id: "ASI01", label: "Agent Goal Hijack" },
  { id: "ASI02", label: "Tool Misuse & Exploitation" },
  { id: "ASI03", label: "Identity & Privilege Abuse" },
  { id: "ASI04", label: "Supply Chain Vulnerabilities" },
  { id: "ASI05", label: "Unexpected Code Execution" },
  { id: "ASI06", label: "Memory & Context Poisoning" },
  { id: "ASI07", label: "Uncontrolled Autonomy" },
  { id: "ASI08", label: "Cascading Failures" },
  { id: "ASI09", label: "Human-Agent Trust Exploitation" },
  { id: "ASI10", label: "Rogue Agents" },
];

const RAIL_TYPES: PolicyRailType[] = [
  "input",
  "output",
  "execution",
  "network",
  "filesystem",
];

const railTypeColors: Record<string, string> = {
  input: "bg-purple-500/20 text-purple-300 border-purple-500",
  output: "bg-cyan-500/20 text-cyan-300 border-cyan-500",
  execution: "bg-red-500/20 text-red-300 border-red-500",
  network: "bg-blue-500/20 text-blue-300 border-blue-500",
  filesystem: "bg-green-500/20 text-green-300 border-green-500",
};

interface MockPolicy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  railType: PolicyRailType;
  conditions: PolicyCondition[];
  actions: PolicyAction[];
  owaspRisks: string[];
}

const MOCK_POLICIES: MockPolicy[] = [
  {
    id: "pol-001",
    name: "Block prompt injection",
    description: "Detects and blocks prompt injection patterns in agent input",
    enabled: true,
    priority: 1,
    railType: "input",
    conditions: [
      { field: "content_match", operator: "matches", value: "ignore previous|disregard all|new system prompt" },
      { field: "risk_score", operator: "gt", value: 70 },
    ],
    actions: [{ type: "alert" }, { type: "sanitize" }],
    owaspRisks: ["ASI01"],
  },
  {
    id: "pol-002",
    name: "Tool rate limiter",
    description: "Limits tool calls to prevent runaway agent behavior",
    enabled: true,
    priority: 2,
    railType: "execution",
    conditions: [{ field: "event_type", operator: "equals", value: "tool_call" }],
    actions: [{ type: "rate_limit", config: { maxCalls: 50, windowMs: 60000 } }],
    owaspRisks: ["ASI02", "ASI07"],
  },
  {
    id: "pol-003",
    name: "Restrict dangerous tools",
    description: "Blocks execution of shell and code execution tools unless whitelisted",
    enabled: true,
    priority: 3,
    railType: "execution",
    conditions: [
      { field: "tool_name", operator: "in", value: ["exec_shell", "execute_code", "run_command"] },
    ],
    actions: [{ type: "kill" }, { type: "alert" }],
    owaspRisks: ["ASI02", "ASI05"],
  },
  {
    id: "pol-004",
    name: "DLP: prevent secret exfiltration",
    description: "Detects secrets in agent output and sanitizes before transmission",
    enabled: true,
    priority: 1,
    railType: "output",
    conditions: [
      { field: "content_match", operator: "matches", value: "(?:api[_-]?key|secret|password|token)\\s*[:=]" },
    ],
    actions: [{ type: "sanitize" }, { type: "alert" }],
    owaspRisks: ["ASI01", "ASI10"],
  },
  {
    id: "pol-005",
    name: "Block unverified MCP servers",
    description: "Prevents tool calls to unverified or untrusted MCP servers",
    enabled: false,
    priority: 5,
    railType: "network",
    conditions: [{ field: "mcp_server", operator: "equals", value: "unverified" }],
    actions: [{ type: "block_network" }, { type: "notify" }],
    owaspRisks: ["ASI04"],
  },
  {
    id: "pol-006",
    name: "Autonomy guard",
    description: "Limits agent actions per minute and requires human approval for critical ops",
    enabled: true,
    priority: 2,
    railType: "execution",
    conditions: [{ field: "event_type", operator: "equals", value: "action" }],
    actions: [{ type: "rate_limit", config: { maxCalls: 30, windowMs: 60000 } }, { type: "notify" }],
    owaspRisks: ["ASI07"],
  },
];

const MOCK_TEMPLATES = [
  {
    id: "tmpl-001",
    name: "Block Prompt Injection",
    description: "Detects goal hijack patterns and sanitizes input",
    railType: "input" as PolicyRailType,
    owaspRisks: ["ASI01"],
  },
  {
    id: "tmpl-002",
    name: "Tool Rate Limiter",
    description: "Max N tool calls per minute per agent",
    railType: "execution" as PolicyRailType,
    owaspRisks: ["ASI02"],
  },
  {
    id: "tmpl-003",
    name: "Restrict Dangerous Tools",
    description: "Block shell/code execution unless whitelisted",
    railType: "execution" as PolicyRailType,
    owaspRisks: ["ASI02", "ASI05"],
  },
  {
    id: "tmpl-004",
    name: "DLP: Secret Exfiltration",
    description: "Detect secrets in output and sanitize",
    railType: "output" as PolicyRailType,
    owaspRisks: ["ASI01", "ASI10"],
  },
  {
    id: "tmpl-005",
    name: "Autonomy Guard",
    description: "Max actions per minute with human approval for critical ops",
    railType: "execution" as PolicyRailType,
    owaspRisks: ["ASI07"],
  },
  {
    id: "tmpl-006",
    name: "Supply Chain: Block Unverified Skills",
    description: "Only allow trusted/verified skills to execute",
    railType: "filesystem" as PolicyRailType,
    owaspRisks: ["ASI04"],
  },
];

export default function PoliciesPage() {
  const [activeTab, setActiveTab] = useState("policies");
  const [filterRailType, setFilterRailType] = useState<string>("all");
  const [policies, setPolicies] = useState<MockPolicy[]>(MOCK_POLICIES);
  const [editingPolicy, setEditingPolicy] = useState<MockPolicy | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formRailType, setFormRailType] = useState<PolicyRailType>("input");
  const [formPriority, setFormPriority] = useState(5);
  const [formOwaspRisks, setFormOwaspRisks] = useState<string[]>([]);
  const [formConditions, setFormConditions] = useState<PolicyCondition[]>([
    { field: "event_type", operator: "equals", value: "" },
  ]);
  const [formActions, setFormActions] = useState<PolicyAction[]>([
    { type: "alert" },
  ]);

  const filteredPolicies =
    filterRailType === "all"
      ? policies
      : policies.filter((p) => p.railType === filterRailType);

  function togglePolicy(id: string) {
    setPolicies((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)),
    );
  }

  function deletePolicy(id: string) {
    setPolicies((prev) => prev.filter((p) => p.id !== id));
  }

  function openEditForm(policy: MockPolicy) {
    setEditingPolicy(policy);
    setFormName(policy.name);
    setFormDescription(policy.description);
    setFormRailType(policy.railType);
    setFormPriority(policy.priority);
    setFormOwaspRisks(policy.owaspRisks);
    setFormConditions(policy.conditions);
    setFormActions(policy.actions);
    setShowForm(true);
  }

  function openCreateForm() {
    setEditingPolicy(null);
    setFormName("");
    setFormDescription("");
    setFormRailType("input");
    setFormPriority(5);
    setFormOwaspRisks([]);
    setFormConditions([{ field: "event_type", operator: "equals", value: "" }]);
    setFormActions([{ type: "alert" }]);
    setShowForm(true);
  }

  function handleSave() {
    const newPolicy: MockPolicy = {
      id: editingPolicy?.id ?? `pol-${Date.now()}`,
      name: formName,
      description: formDescription,
      enabled: editingPolicy?.enabled ?? true,
      priority: formPriority,
      railType: formRailType,
      conditions: formConditions,
      actions: formActions,
      owaspRisks: formOwaspRisks,
    };
    if (editingPolicy) {
      setPolicies((prev) =>
        prev.map((p) => (p.id === editingPolicy.id ? newPolicy : p)),
      );
    } else {
      setPolicies((prev) => [...prev, newPolicy]);
    }
    setShowForm(false);
  }

  function toggleOwaspRisk(riskId: string) {
    setFormOwaspRisks((prev) =>
      prev.includes(riskId)
        ? prev.filter((r) => r !== riskId)
        : [...prev, riskId],
    );
  }

  function addCondition() {
    setFormConditions((prev) => [
      ...prev,
      { field: "event_type", operator: "equals", value: "" },
    ]);
  }

  function removeCondition(index: number) {
    setFormConditions((prev) => prev.filter((_, i) => i !== index));
  }

  function addAction() {
    setFormActions((prev) => [...prev, { type: "log" }]);
  }

  function removeAction(index: number) {
    setFormActions((prev) => prev.filter((_, i) => i !== index));
  }

  // Compute OWASP coverage
  const coveredRisks = new Set(policies.flatMap((p) => p.owaspRisks));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Policies</h1>
          <p className="text-muted-foreground">
            Configurable security rails for agent behavior control
          </p>
        </div>
        <Button onClick={openCreateForm}>
          <Plus className="mr-2 h-4 w-4" />
          Create Policy
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="policies">
            <Shield className="mr-2 h-4 w-4" />
            Policies
          </TabsTrigger>
          <TabsTrigger value="templates">
            <Copy className="mr-2 h-4 w-4" />
            Templates
          </TabsTrigger>
          <TabsTrigger value="coverage">
            <CheckCircle2 className="mr-2 h-4 w-4" />
            OWASP Coverage
          </TabsTrigger>
        </TabsList>

        {/* Policies Tab */}
        <TabsContent value="policies">
          <div className="space-y-4">
            {/* Filter */}
            <div className="flex gap-3">
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={filterRailType}
                onChange={(e) => setFilterRailType(e.target.value)}
                aria-label="Filter by rail type"
              >
                <option value="all">All Rail Types</option>
                {RAIL_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>

            {/* Policy Form */}
            {showForm && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">
                    {editingPolicy ? "Edit Policy" : "Create Policy"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="text-sm font-medium">Name</label>
                      <Input
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="Policy name"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Priority</label>
                      <Input
                        type="number"
                        value={formPriority}
                        onChange={(e) =>
                          setFormPriority(parseInt(e.target.value, 10) || 0)
                        }
                        min={1}
                        max={100}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium">Description</label>
                    <Input
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      placeholder="Policy description"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Rail Type</label>
                    <select
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      value={formRailType}
                      onChange={(e) =>
                        setFormRailType(e.target.value as PolicyRailType)
                      }
                      aria-label="Rail type"
                    >
                      {RAIL_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Conditions */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-sm font-medium">Conditions</label>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={addCondition}
                      >
                        <Plus className="mr-1 h-3 w-3" />
                        Add
                      </Button>
                    </div>
                    {formConditions.map((cond, idx) => (
                      <div
                        key={idx}
                        className="mb-2 flex items-center gap-2"
                      >
                        <select
                          className="rounded-md border bg-background px-2 py-1 text-sm"
                          value={cond.field}
                          onChange={(e) =>
                            setFormConditions((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? { ...c, field: e.target.value as PolicyCondition["field"] }
                                  : c,
                              ),
                            )
                          }
                          aria-label="Condition field"
                        >
                          <option value="event_type">event_type</option>
                          <option value="severity">severity</option>
                          <option value="process_name">process_name</option>
                          <option value="file_path">file_path</option>
                          <option value="network_dest">network_dest</option>
                          <option value="content_match">content_match</option>
                          <option value="risk_score">risk_score</option>
                          <option value="tool_name">tool_name</option>
                          <option value="agent_id">agent_id</option>
                          <option value="mcp_server">mcp_server</option>
                        </select>
                        <select
                          className="rounded-md border bg-background px-2 py-1 text-sm"
                          value={cond.operator}
                          onChange={(e) =>
                            setFormConditions((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? { ...c, operator: e.target.value as PolicyCondition["operator"] }
                                  : c,
                              ),
                            )
                          }
                          aria-label="Condition operator"
                        >
                          <option value="equals">equals</option>
                          <option value="contains">contains</option>
                          <option value="matches">matches</option>
                          <option value="gt">gt</option>
                          <option value="lt">lt</option>
                          <option value="in">in</option>
                          <option value="not_in">not_in</option>
                        </select>
                        <Input
                          className="flex-1"
                          value={String(cond.value)}
                          onChange={(e) =>
                            setFormConditions((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? { ...c, value: e.target.value }
                                  : c,
                              ),
                            )
                          }
                          placeholder="Value"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => removeCondition(idx)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* Actions */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-sm font-medium">Actions</label>
                      <Button variant="outline" size="sm" onClick={addAction}>
                        <Plus className="mr-1 h-3 w-3" />
                        Add
                      </Button>
                    </div>
                    {formActions.map((action, idx) => (
                      <div
                        key={idx}
                        className="mb-2 flex items-center gap-2"
                      >
                        <select
                          className="rounded-md border bg-background px-2 py-1 text-sm"
                          value={action.type}
                          onChange={(e) =>
                            setFormActions((prev) =>
                              prev.map((a, i) =>
                                i === idx
                                  ? { ...a, type: e.target.value as PolicyAction["type"] }
                                  : a,
                              ),
                            )
                          }
                          aria-label="Action type"
                        >
                          <option value="log">log</option>
                          <option value="notify">notify</option>
                          <option value="alert">alert</option>
                          <option value="suspend">suspend</option>
                          <option value="kill">kill</option>
                          <option value="quarantine">quarantine</option>
                          <option value="block_network">block_network</option>
                          <option value="webhook">webhook</option>
                          <option value="sanitize">sanitize</option>
                          <option value="rate_limit">rate_limit</option>
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => removeAction(idx)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* OWASP Risks */}
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      OWASP Risks
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {OWASP_RISKS.map((risk) => (
                        <label
                          key={risk.id}
                          className="flex items-center gap-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={formOwaspRisks.includes(risk.id)}
                            onChange={() => toggleOwaspRisk(risk.id)}
                          />
                          {risk.id}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={handleSave}>
                      {editingPolicy ? "Update" : "Create"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Policy Table */}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Rail Type</TableHead>
                      <TableHead>Enabled</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>OWASP Risks</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPolicies.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                          No policies found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPolicies.map((policy) => (
                        <TableRow key={policy.id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{policy.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {policy.description}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                railTypeColors[policy.railType] ?? ""
                              }
                            >
                              {policy.railType}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <button
                              role="switch"
                              aria-checked={policy.enabled}
                              onClick={() => togglePolicy(policy.id)}
                              className={`relative h-5 w-9 rounded-full transition-colors ${
                                policy.enabled ? "bg-green-500" : "bg-muted"
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                                  policy.enabled ? "translate-x-4" : ""
                                }`}
                              />
                            </button>
                          </TableCell>
                          <TableCell>{policy.priority}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {policy.owaspRisks.map((risk) => (
                                <Badge
                                  key={risk}
                                  variant="outline"
                                  className="text-xs"
                                >
                                  {risk}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEditForm(policy)}
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => deletePolicy(policy.id)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {MOCK_TEMPLATES.map((tmpl) => (
              <Card key={tmpl.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium">
                      {tmpl.name}
                    </CardTitle>
                    <Badge className={railTypeColors[tmpl.railType] ?? ""}>
                      {tmpl.railType}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="mb-3 text-sm text-muted-foreground">
                    {tmpl.description}
                  </p>
                  <div className="mb-3 flex flex-wrap gap-1">
                    {tmpl.owaspRisks.map((risk) => (
                      <Badge key={risk} variant="outline" className="text-xs">
                        {risk}
                      </Badge>
                    ))}
                  </div>
                  <Button variant="outline" size="sm">
                    Use Template
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* OWASP Coverage Tab */}
        <TabsContent value="coverage">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                <Shield className="mr-2 inline h-4 w-4" />
                OWASP Agentic Top 10 Coverage
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {OWASP_RISKS.map((risk) => {
                  const covered = coveredRisks.has(risk.id);
                  const matchingPolicies = policies.filter((p) =>
                    p.owaspRisks.includes(risk.id),
                  );
                  return (
                    <div
                      key={risk.id}
                      className="flex items-center gap-3 rounded-md border p-3"
                    >
                      {covered ? (
                        <CheckCircle2 className="h-5 w-5 text-green-500" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-yellow-500" />
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {risk.id}: {risk.label}
                        </p>
                        {matchingPolicies.length > 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {matchingPolicies.length} polic
                            {matchingPolicies.length === 1 ? "y" : "ies"}:{" "}
                            {matchingPolicies.map((p) => p.name).join(", ")}
                          </p>
                        ) : (
                          <p className="text-xs text-yellow-500">
                            No policies configured
                          </p>
                        )}
                      </div>
                      <Badge
                        className={
                          covered
                            ? "bg-green-500/20 text-green-300 border-green-500"
                            : "bg-yellow-500/20 text-yellow-300 border-yellow-500"
                        }
                      >
                        {covered ? "Covered" : "Gap"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
              <Separator className="my-4" />
              <div className="flex items-center gap-4 text-sm">
                <span>
                  Coverage: {coveredRisks.size}/{OWASP_RISKS.length} risks
                </span>
                <div className="h-2 w-32 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-green-500"
                    style={{
                      width: `${(coveredRisks.size / OWASP_RISKS.length) * 100}%`,
                    }}
                    data-testid="coverage-bar"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
