import * as fs from 'node:fs';
import * as path from 'node:path';
import { ScannedDbConfig, DbType, DEFAULT_PORTS } from '../types.js';

export class ProjectScanner {
  async scan(projectDir: string): Promise<ScannedDbConfig[]> {
    const results: ScannedDbConfig[] = [];

    const scanners: Array<{ file: string; parser: (content: string, file: string) => ScannedDbConfig[] }> = [
      { file: '.env', parser: this.parseEnvFile.bind(this) },
      { file: 'appsettings.json', parser: this.parseAppSettings.bind(this) },
      { file: 'appsettings.Development.json', parser: this.parseAppSettings.bind(this) },
      { file: 'application.yml', parser: this.parseApplicationYml.bind(this) },
      { file: 'application.properties', parser: this.parseApplicationProperties.bind(this) },
      { file: 'docker-compose.yml', parser: this.parseDockerCompose.bind(this) },
      { file: 'docker-compose.yaml', parser: this.parseDockerCompose.bind(this) },
    ];

    // Also scan .env.* variants
    try {
      const files = fs.readdirSync(projectDir);
      for (const f of files) {
        if (f.startsWith('.env.') && f !== '.env') {
          scanners.push({ file: f, parser: this.parseEnvFile.bind(this) });
        }
      }
    } catch {
      // Directory not readable
    }

    for (const { file, parser } of scanners) {
      const filePath = path.join(projectDir, file);
      try {
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf-8');
          const configs = parser(content, file);
          results.push(...configs);
        }
      } catch {
        // Skip unreadable files
      }
    }

    return results;
  }

  private parseEnvFile(content: string, source: string): ScannedDbConfig[] {
    const results: ScannedDbConfig[] = [];
    const lines = content.split('\n');
    const vars: Record<string, string> = {};

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const key = trimmed.substring(0, eqIndex).trim();
      const value = trimmed.substring(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      vars[key.toUpperCase()] = value;
    }

    // Check for connection string patterns
    const connStringKeys = ['DATABASE_URL', 'DB_URL', 'CONNECTION_STRING', 'DB_CONNECTION'];
    for (const key of connStringKeys) {
      if (vars[key]) {
        const parsed = this.parseConnectionString(vars[key], source);
        if (parsed) results.push(parsed);
      }
    }

    // Check for individual DB settings
    const host = vars['DB_HOST'] || vars['DATABASE_HOST'];
    const dbName = vars['DB_NAME'] || vars['DB_DATABASE'] || vars['DATABASE_NAME'];
    if (host && dbName) {
      const port = parseInt(vars['DB_PORT'] || vars['DATABASE_PORT'] || '0', 10);
      const dbType = this.guessDbType(vars['DB_TYPE'] || vars['DB_DRIVER'] || '', port);
      results.push({
        dbType,
        host,
        port: port || DEFAULT_PORTS[dbType],
        database: dbName,
        source,
      });
    }

    return results;
  }

  private parseAppSettings(content: string, source: string): ScannedDbConfig[] {
    const results: ScannedDbConfig[] = [];
    try {
      const json = JSON.parse(content);
      const connStrings = json.ConnectionStrings || json.connectionStrings;
      if (connStrings && typeof connStrings === 'object') {
        for (const [, value] of Object.entries(connStrings)) {
          if (typeof value === 'string') {
            const parsed = this.parseConnectionString(value, source);
            if (parsed) results.push(parsed);
          }
        }
      }
    } catch {
      // Invalid JSON
    }
    return results;
  }

  private parseApplicationYml(content: string, source: string): ScannedDbConfig[] {
    const results: ScannedDbConfig[] = [];
    // Simple YAML parsing for spring datasource URL
    const urlMatch = content.match(/url:\s*(.+)/);
    if (urlMatch) {
      const parsed = this.parseConnectionString(urlMatch[1].trim(), source);
      if (parsed) results.push(parsed);
    }
    return results;
  }

  private parseApplicationProperties(content: string, source: string): ScannedDbConfig[] {
    const results: ScannedDbConfig[] = [];
    const lines = content.split('\n');
    for (const line of lines) {
      if (line.includes('datasource.url=') || line.includes('jdbc.url=')) {
        const value = line.split('=').slice(1).join('=').trim();
        const parsed = this.parseConnectionString(value, source);
        if (parsed) results.push(parsed);
      }
    }
    return results;
  }

  private parseDockerCompose(content: string, source: string): ScannedDbConfig[] {
    const results: ScannedDbConfig[] = [];
    // Simple pattern matching for common DB images
    const imagePatterns: Array<{ pattern: RegExp; dbType: DbType }> = [
      { pattern: /image:\s*['"]?(mysql|mariadb)/i, dbType: 'mysql' },
      { pattern: /image:\s*['"]?postgres/i, dbType: 'postgresql' },
      { pattern: /image:\s*['"]?mcr\.microsoft\.com\/mssql/i, dbType: 'mssql' },
      { pattern: /image:\s*['"]?oracle/i, dbType: 'oracle' },
      { pattern: /image:\s*['"]?mariadb/i, dbType: 'mariadb' },
    ];

    for (const { pattern, dbType } of imagePatterns) {
      if (pattern.test(content)) {
        // Try to extract port mapping
        const portMatch = content.match(new RegExp(`(\\d+):${DEFAULT_PORTS[dbType]}`));
        const port = portMatch ? parseInt(portMatch[1], 10) : DEFAULT_PORTS[dbType];

        // Try to extract database name from environment
        const dbNameMatch = content.match(/(?:MYSQL_DATABASE|POSTGRES_DB|MSSQL_DATABASE|SA_DATABASE)[=:]\s*['"]?(\w+)/i);

        results.push({
          dbType,
          host: 'localhost',
          port,
          database: dbNameMatch?.[1] ?? '',
          source,
        });
      }
    }

    return results;
  }

  private parseConnectionString(connStr: string, source: string): ScannedDbConfig | null {
    // JDBC URL: jdbc:mysql://host:port/database
    const jdbcMatch = connStr.match(/jdbc:(mysql|mariadb|postgresql|sqlserver|oracle)[:\w]*:\/\/([^:/]+)(?::(\d+))?(?:\/([^?;]+))?/i);
    if (jdbcMatch) {
      const dbType = this.normalizeDbType(jdbcMatch[1]);
      return {
        dbType,
        host: jdbcMatch[2],
        port: parseInt(jdbcMatch[3] ?? String(DEFAULT_PORTS[dbType]), 10),
        database: jdbcMatch[4] ?? '',
        source,
      };
    }

    // Standard URL: postgres://user:pass@host:port/database
    const urlMatch = connStr.match(/(mysql|mariadb|postgres(?:ql)?|mssql|sqlserver):\/\/(?:[^@]+@)?([^:/]+)(?::(\d+))?(?:\/([^?]+))?/i);
    if (urlMatch) {
      const dbType = this.normalizeDbType(urlMatch[1]);
      return {
        dbType,
        host: urlMatch[2],
        port: parseInt(urlMatch[3] ?? String(DEFAULT_PORTS[dbType]), 10),
        database: urlMatch[4] ?? '',
        source,
      };
    }

    // ADO.NET: Server=host;Database=db;
    const serverMatch = connStr.match(/(?:Server|Data Source)=([^;,]+)/i);
    const dbMatch = connStr.match(/(?:Database|Initial Catalog)=([^;]+)/i);
    if (serverMatch) {
      const hostPort = serverMatch[1].split(',');
      const host = hostPort[0].trim();
      const port = hostPort[1] ? parseInt(hostPort[1].trim(), 10) : 1433;
      return {
        dbType: 'mssql',
        host,
        port,
        database: dbMatch?.[1]?.trim() ?? '',
        source,
      };
    }

    return null;
  }

  private normalizeDbType(raw: string): DbType {
    const lower = raw.toLowerCase();
    if (lower.includes('sqlserver') || lower.includes('mssql')) return 'mssql';
    if (lower.includes('mariadb')) return 'mariadb';
    if (lower.includes('mysql')) return 'mysql';
    if (lower.includes('postgres')) return 'postgresql';
    if (lower.includes('oracle')) return 'oracle';
    return 'mssql';
  }

  private guessDbType(driver: string, port: number): DbType {
    const lower = driver.toLowerCase();
    if (lower.includes('mysql')) return 'mysql';
    if (lower.includes('mariadb')) return 'mariadb';
    if (lower.includes('postgres') || lower.includes('pg')) return 'postgresql';
    if (lower.includes('mssql') || lower.includes('sqlserver')) return 'mssql';
    if (lower.includes('oracle')) return 'oracle';

    // Guess by port
    switch (port) {
      case 3306: return 'mysql';
      case 5432: return 'postgresql';
      case 1433: return 'mssql';
      case 1521: return 'oracle';
      default: return 'mssql';
    }
  }
}
