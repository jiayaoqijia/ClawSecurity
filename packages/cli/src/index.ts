#!/usr/bin/env node --import tsx

import { Command } from "commander";
import { registerScanCommand } from "./commands/scan.js";
import { registerFixCommand } from "./commands/fix.js";
import { registerReportCommand } from "./commands/report.js";
import { registerScheduleCommand } from "./commands/schedule.js";
import { registerIntegrationCommand } from "./commands/integration.js";
import { registerSettingsCommand } from "./commands/settings.js";

const program = new Command();

program
  .name("clawsec")
  .description("ClawSecurity — security scanning and remediation CLI")
  .version("0.1.0")
  .addHelpText("after", "\nDISCLAIMER: ClawSecurity is provided \"as is\" without warranty. Scan results and patches are informational only and do not constitute professional security advice. Use at your own risk.");

registerScanCommand(program);
registerFixCommand(program);
registerReportCommand(program);
registerScheduleCommand(program);
registerIntegrationCommand(program);
registerSettingsCommand(program);

program.parse();
