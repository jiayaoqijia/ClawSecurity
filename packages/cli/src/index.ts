#!/usr/bin/env node --import tsx

import { Command } from "commander";
import { registerScanCommand } from "./commands/scan.js";
import { registerFixCommand } from "./commands/fix.js";
import { registerReportCommand } from "./commands/report.js";

const program = new Command();

program
  .name("clawsec")
  .description("ClawSecurity — security scanning and remediation CLI")
  .version("0.1.0");

registerScanCommand(program);
registerFixCommand(program);
registerReportCommand(program);

program.parse();
