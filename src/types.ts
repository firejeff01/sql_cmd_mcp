export type DbType = 'mssql' | 'mysql' | 'mariadb' | 'postgresql' | 'oracle';

export type CliTool = 'sqlcmd' | 'mysql' | 'mariadb' | 'psql' | 'sqlplus' | 'sqlcl';

export const DB_CLI_MAP: Record<DbType, CliTool> = {
  mssql: 'sqlcmd',
  mysql: 'mysql',
  mariadb: 'mariadb',
  postgresql: 'psql',
  oracle: 'sqlplus',
};

export interface ConnectionInfo {
  host: string;
  port?: number;
  database: string;
  username?: string;
  password?: string;
}

export interface ProfileLimits {
  timeoutSeconds: number;
  maxRows: number;
}

export interface ConnectionProfile {
  dbType: DbType;
  cli: CliTool;
  connection: ConnectionInfo;
  limits?: ProfileLimits;
}

export interface ConfigFile {
  version: number;
  activeProfile: string;
  profiles: Record<string, ConnectionProfile>;
}

export interface TemporaryConnection {
  id: string;
  type: 'temporary';
  dbType: DbType;
  cli: CliTool;
  connection: ConnectionInfo;
}

export interface CliStatus {
  dbType: DbType;
  cli: CliTool;
  installed: boolean;
  version?: string;
  path?: string;
}

export interface DoctorResult {
  serverVersion: string;
  cliStatus: CliStatus[];
  issues: string[];
}

export interface ScannedDbConfig {
  dbType: DbType;
  host: string;
  port: number;
  database: string;
  source: string;
}

export interface QueryResult {
  success: boolean;
  columns?: string[];
  rows?: Record<string, unknown>[];
  rowCount?: number;
  error?: string;
  truncated?: boolean;
}

export const DEFAULT_LIMITS: ProfileLimits = {
  timeoutSeconds: 30,
  maxRows: 500,
};

export const DEFAULT_PORTS: Record<DbType, number> = {
  mssql: 1433,
  mysql: 3306,
  mariadb: 3306,
  postgresql: 5432,
  oracle: 1521,
};
