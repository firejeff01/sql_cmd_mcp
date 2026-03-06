#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { CliManager } from './cli/CliManager.js';
import { CliExecutor } from './cli/CliExecutor.js';
import { ConfigManager } from './config/ConfigManager.js';
import { ProjectScanner } from './scanner/ProjectScanner.js';
import { SqlValidator } from './validator/SqlValidator.js';
import { ResultFormatter } from './formatter/ResultFormatter.js';
import { ConnectionStore } from './server/ConnectionStore.js';
import {
  DbType,
  DB_CLI_MAP,
  DEFAULT_LIMITS,
  ConnectionProfile,
} from './types.js';

const SERVER_VERSION = '2.0';

const cliManager = new CliManager();
const cliExecutor = new CliExecutor();
const sqlValidator = new SqlValidator();
const resultFormatter = new ResultFormatter();
const connectionStore = new ConnectionStore();
const projectDir = process.cwd();
const configManager = new ConfigManager(projectDir);
const projectScanner = new ProjectScanner();

const server = new McpServer({
  name: 'dbcli-server',
  version: SERVER_VERSION,
});

// ─── Tool: doctor ───────────────────────────────────────────

server.tool(
  'doctor',
  'Returns system diagnostics including CLI tool status and issues',
  {},
  async () => {
    const cliStatuses = await cliManager.detectAllClis();
    const issues: string[] = [];

    for (const status of cliStatuses) {
      if (!status.installed) {
        issues.push(`${status.cli} not installed`);
      }
    }

    const result = {
      serverVersion: SERVER_VERSION,
      cliStatus: cliStatuses.map(s => ({
        dbType: s.dbType,
        cli: s.cli,
        installed: s.installed,
        ...(s.version ? { version: s.version } : {}),
        ...(s.path ? { path: s.path } : {}),
      })),
      issues,
    };

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
    };
  },
);

// ─── Tool: scanProjectDbConfigs ─────────────────────────────

server.tool(
  'scanProjectDbConfigs',
  'Detects database configurations from project files',
  {},
  async () => {
    const configs = await projectScanner.scan(projectDir);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(configs, null, 2) }],
    };
  },
);

// ─── Tool: initConfig ───────────────────────────────────────

server.tool(
  'initConfig',
  'Creates a persistent configuration profile',
  {
    profileName: z.string().describe('Name of the profile (e.g., "dev", "staging")'),
    dbType: z.enum(['mssql', 'mysql', 'mariadb', 'postgresql', 'oracle']).describe('Database type'),
    cli: z.string().optional().describe('CLI tool name (auto-detected from dbType if omitted)'),
    host: z.string().describe('Database host'),
    port: z.number().optional().describe('Database port'),
    database: z.string().describe('Database name'),
    username: z.string().optional().describe('Database username'),
    password: z.string().optional().describe('Database password'),
    timeoutSeconds: z.number().optional().describe('Query timeout in seconds'),
    maxRows: z.number().optional().describe('Maximum rows to return'),
  },
  async (params) => {
    const config = configManager.initConfig(params as Parameters<typeof configManager.initConfig>[0]);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(config, null, 2) }],
    };
  },
);

// ─── Tool: setActiveProfile ─────────────────────────────────

server.tool(
  'setActiveProfile',
  'Sets the active configuration profile',
  {
    profileName: z.string().describe('Name of the profile to activate'),
  },
  async ({ profileName }) => {
    try {
      const config = configManager.setActiveProfile(profileName);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ activeProfile: config.activeProfile }, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: (err as Error).message }) }],
        isError: true,
      };
    }
  },
);

// ─── Tool: getInstallInstructions ───────────────────────────

server.tool(
  'getInstallInstructions',
  'Returns installation instructions for a database CLI tool',
  {
    dbType: z.enum(['mssql', 'mysql', 'mariadb', 'postgresql', 'oracle']).describe('Database type'),
  },
  async ({ dbType }) => {
    const instructions = cliManager.getInstallInstructions(dbType);
    const cliStatus = await cliManager.detectCli(dbType);
    instructions.installed = cliStatus.installed;

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(instructions, null, 2) }],
    };
  },
);

// ─── Tool: createTemporaryConnection ────────────────────────

server.tool(
  'createTemporaryConnection',
  'Creates a runtime-only database connection (not persisted to disk)',
  {
    dbType: z.enum(['mssql', 'mysql', 'mariadb', 'postgresql', 'oracle']).describe('Database type'),
    host: z.string().describe('Database host'),
    port: z.number().optional().describe('Database port'),
    database: z.string().describe('Database name'),
    username: z.string().optional().describe('Database username'),
    password: z.string().optional().describe('Database password'),
  },
  async (params) => {
    const conn = connectionStore.create(params);

    // Return without exposing password
    const safeConn = {
      id: conn.id,
      type: conn.type,
      dbType: conn.dbType,
      cli: conn.cli,
      connection: {
        host: conn.connection.host,
        ...(conn.connection.port ? { port: conn.connection.port } : {}),
        database: conn.connection.database,
        ...(conn.connection.username ? { username: conn.connection.username } : {}),
        ...(conn.connection.password ? { password: '***' } : {}),
      },
    };

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(safeConn, null, 2) }],
    };
  },
);

// ─── Tool: runSelectQuery ───────────────────────────────────

server.tool(
  'runSelectQuery',
  'Executes a read-only SELECT SQL query',
  {
    sql: z.string().describe('The SELECT SQL query to execute'),
    connectionId: z.string().optional().describe('Temporary connection ID (uses active profile if omitted)'),
  },
  async ({ sql, connectionId }) => {
    // 1. Validate SQL
    const validation = sqlValidator.validate(sql);
    if (!validation.allowed) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: validation.reason, allowed: false }) }],
        isError: true,
      };
    }

    // 2. Resolve connection
    let dbType: DbType;
    let connectionInfo: ConnectionProfile['connection'];
    let limits = DEFAULT_LIMITS;

    if (connectionId) {
      const tempConn = connectionStore.get(connectionId);
      if (!tempConn) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: `Temporary connection "${connectionId}" not found` }) }],
          isError: true,
        };
      }
      dbType = tempConn.dbType;
      connectionInfo = tempConn.connection;
    } else {
      // Try active profile
      const profile = configManager.getActiveProfile();
      if (profile) {
        dbType = profile.dbType;
        connectionInfo = profile.connection;
        limits = profile.limits ?? DEFAULT_LIMITS;
      } else {
        // Try first temporary connection
        const tempConn = connectionStore.getFirst();
        if (tempConn) {
          dbType = tempConn.dbType;
          connectionInfo = tempConn.connection;
        } else {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                error: 'No database connection found.',
                prompt: 'No database configuration found.\n\nCreate configuration profile?\n\n1 Yes – create config file\n2 No – temporary connection',
              }),
            }],
            isError: true,
          };
        }
      }
    }

    // 3. Check CLI availability
    const cliStatus = await cliManager.detectCli(dbType);
    if (!cliStatus.installed) {
      const instructions = cliManager.getInstallInstructions(dbType);
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({
            error: `CLI tool "${DB_CLI_MAP[dbType]}" is not installed`,
            installInstructions: instructions.instructions,
          }),
        }],
        isError: true,
      };
    }

    // 4. Execute query
    const execResult = await cliExecutor.execute(dbType, connectionInfo, sql, limits);

    // 5. Format result
    const queryResult = resultFormatter.format(execResult, limits);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(queryResult, null, 2) }],
      ...(queryResult.success ? {} : { isError: true }),
    };
  },
);

// ─── Start Server ───────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();

  // Clean up temporary connections on shutdown
  process.on('SIGINT', () => {
    connectionStore.clear();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    connectionStore.clear();
    process.exit(0);
  });

  await server.connect(transport);
}

main().catch((err) => {
  console.error('Failed to start MCP server:', err);
  process.exit(1);
});
