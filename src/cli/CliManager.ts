import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { CliStatus, CliTool, DbType, DB_CLI_MAP } from '../types.js';

const execFileAsync = promisify(execFile);

interface InstallInstructions {
  dbType: DbType;
  cli: CliTool;
  installed: boolean;
  instructions: Record<string, string>;
}

const INSTALL_INSTRUCTIONS: Record<DbType, { windows: string; linux: string; macos: string }> = {
  mssql: {
    windows: 'winget install Microsoft.SQLCMD',
    linux: 'sudo apt install mssql-tools',
    macos: 'brew install mssql-tools',
  },
  mysql: {
    windows: 'winget install Oracle.MySQL',
    linux: 'sudo apt install mysql-client',
    macos: 'brew install mysql-client',
  },
  mariadb: {
    windows: 'winget install MariaDB.Server',
    linux: 'sudo apt install mariadb-client',
    macos: 'brew install mariadb',
  },
  postgresql: {
    windows: 'winget install PostgreSQL.PostgreSQL',
    linux: 'sudo apt install postgresql-client',
    macos: 'brew install libpq',
  },
  oracle: {
    windows: 'Download from https://www.oracle.com/database/technologies/instant-client.html',
    linux: 'sudo apt install oracle-instantclient-sqlplus',
    macos: 'brew install instantclient-sqlplus',
  },
};

export class CliManager {
  async detectCli(dbType: DbType): Promise<CliStatus> {
    const cli = DB_CLI_MAP[dbType];
    const result: CliStatus = {
      dbType,
      cli,
      installed: false,
    };

    try {
      const cmd = process.platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execFileAsync(cmd, [cli]);
      const path = stdout.trim().split('\n')[0].trim();

      result.installed = true;
      result.path = path;

      // Try to get version
      try {
        const version = await this.getCliVersion(cli);
        if (version) result.version = version;
      } catch {
        // Version detection is best-effort
      }
    } catch {
      // CLI not found
    }

    return result;
  }

  async detectAllClis(): Promise<CliStatus[]> {
    const dbTypes: DbType[] = ['mssql', 'mysql', 'mariadb', 'postgresql', 'oracle'];
    return Promise.all(dbTypes.map(dt => this.detectCli(dt)));
  }

  getInstallInstructions(dbType: DbType): InstallInstructions {
    const cli = DB_CLI_MAP[dbType];
    const instructions = INSTALL_INSTRUCTIONS[dbType];
    const platform = this.getPlatformKey();

    return {
      dbType,
      cli,
      installed: false,
      instructions: {
        [platform]: instructions[platform],
        ...instructions,
      },
    };
  }

  private getPlatformKey(): 'windows' | 'linux' | 'macos' {
    switch (process.platform) {
      case 'win32': return 'windows';
      case 'darwin': return 'macos';
      default: return 'linux';
    }
  }

  private async getCliVersion(cli: CliTool): Promise<string | undefined> {
    try {
      const versionArgs: Record<CliTool, string[]> = {
        sqlcmd: ['-?'],
        mysql: ['--version'],
        mariadb: ['--version'],
        psql: ['--version'],
        sqlplus: ['-v'],
        sqlcl: ['-version'],
      };

      const { stdout, stderr } = await execFileAsync(cli, versionArgs[cli], { timeout: 5000 });
      const output = stdout || stderr;
      // Extract version number pattern
      const match = output.match(/(\d+\.\d+[\.\d]*)/);
      return match ? match[1] : undefined;
    } catch {
      return undefined;
    }
  }
}
