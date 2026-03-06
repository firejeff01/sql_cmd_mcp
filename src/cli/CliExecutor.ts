import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ConnectionInfo, DbType, CliTool, DB_CLI_MAP, ProfileLimits, DEFAULT_LIMITS } from '../types.js';

const execFileAsync = promisify(execFile);

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export class CliExecutor {
  async execute(
    dbType: DbType,
    connection: ConnectionInfo,
    sql: string,
    limits?: ProfileLimits,
  ): Promise<ExecutionResult> {
    const cli = DB_CLI_MAP[dbType];
    const args = this.buildArgs(dbType, cli, connection, sql);
    const timeout = ((limits ?? DEFAULT_LIMITS).timeoutSeconds) * 1000;

    try {
      const { stdout, stderr } = await execFileAsync(cli, args, {
        timeout,
        maxBuffer: 10 * 1024 * 1024, // 10MB
        windowsHide: true,
      });

      return { stdout, stderr, exitCode: 0 };
    } catch (err: unknown) {
      const error = err as { killed?: boolean; code?: string | number; stdout?: string; stderr?: string };

      if (error.killed || error.code === 'ETIMEDOUT') {
        return {
          stdout: '',
          stderr: `Query timed out after ${(limits ?? DEFAULT_LIMITS).timeoutSeconds} seconds`,
          exitCode: 124,
        };
      }

      return {
        stdout: error.stdout ?? '',
        stderr: error.stderr ?? (err instanceof Error ? err.message : String(err)),
        exitCode: typeof error.code === 'number' ? error.code : 1,
      };
    }
  }

  private buildArgs(dbType: DbType, cli: CliTool, conn: ConnectionInfo, sql: string): string[] {
    switch (dbType) {
      case 'mssql':
        return this.buildSqlcmdArgs(conn, sql);
      case 'mysql':
      case 'mariadb':
        return this.buildMysqlArgs(conn, sql, cli);
      case 'postgresql':
        return this.buildPsqlArgs(conn, sql);
      case 'oracle':
        return this.buildOracleArgs(conn, sql);
      default:
        throw new Error(`Unsupported database type: ${dbType}`);
    }
  }

  private buildSqlcmdArgs(conn: ConnectionInfo, sql: string): string[] {
    const args: string[] = [];
    const host = conn.port ? `${conn.host},${conn.port}` : conn.host;
    args.push('-S', host);
    if (conn.database) args.push('-d', conn.database);
    if (conn.username) {
      args.push('-U', conn.username);
      if (conn.password) args.push('-P', conn.password);
    } else {
      args.push('-E'); // Windows authentication
    }
    args.push('-Q', sql);
    args.push('-W'); // Remove trailing spaces
    args.push('-s', '\t'); // Tab separator
    args.push('-h', '-1'); // No headers count
    return args;
  }

  private buildMysqlArgs(conn: ConnectionInfo, sql: string, cli: string): string[] {
    const args: string[] = [];
    args.push('-h', conn.host);
    if (conn.port) args.push('-P', String(conn.port));
    if (conn.database) args.push('-D', conn.database);
    if (conn.username) args.push('-u', conn.username);
    if (conn.password) args.push(`-p${conn.password}`);
    args.push('-e', sql);
    args.push('--batch'); // Tab-separated output
    return args;
  }

  private buildPsqlArgs(conn: ConnectionInfo, sql: string): string[] {
    const args: string[] = [];
    args.push('-h', conn.host);
    if (conn.port) args.push('-p', String(conn.port));
    if (conn.database) args.push('-d', conn.database);
    if (conn.username) args.push('-U', conn.username);
    args.push('-c', sql);
    args.push('--no-psqlrc');
    args.push('-t'); // Tuples only
    args.push('-A'); // Unaligned output
    args.push('-F', '\t'); // Tab separator
    return args;
  }

  private buildOracleArgs(conn: ConnectionInfo, sql: string): string[] {
    const user = conn.username ?? '';
    const pass = conn.password ?? '';
    const host = conn.host;
    const port = conn.port ?? 1521;
    const db = conn.database;
    const connStr = `${user}/${pass}@${host}:${port}/${db}`;

    // Oracle sqlplus expects SQL via stdin, but we use a heredoc approach
    return [connStr, '@/dev/stdin'];
  }
}
