import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ConfigFile,
  ConnectionProfile,
  DbType,
  CliTool,
  ConnectionInfo,
  ProfileLimits,
  DB_CLI_MAP,
  DEFAULT_LIMITS,
} from '../types.js';

const CONFIG_DIR = '.mcp';
const CONFIG_FILE = 'dbcli.config.json';

export class ConfigManager {
  private configDir: string;
  private configPath: string;

  constructor(projectDir: string) {
    this.configDir = path.join(projectDir, CONFIG_DIR);
    this.configPath = path.join(this.configDir, CONFIG_FILE);
  }

  configExists(): boolean {
    return fs.existsSync(this.configPath);
  }

  load(): ConfigFile | null {
    if (!this.configExists()) return null;
    try {
      const content = fs.readFileSync(this.configPath, 'utf-8');
      return JSON.parse(content) as ConfigFile;
    } catch {
      return null;
    }
  }

  save(config: ConfigFile): void {
    if (!fs.existsSync(this.configDir)) {
      fs.mkdirSync(this.configDir, { recursive: true });
    }
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  initConfig(params: {
    profileName: string;
    dbType: DbType;
    cli?: CliTool;
    host: string;
    port?: number;
    database: string;
    username?: string;
    password?: string;
    timeoutSeconds?: number;
    maxRows?: number;
  }): ConfigFile {
    const existing = this.load();
    const config: ConfigFile = existing ?? {
      version: 1,
      activeProfile: params.profileName,
      profiles: {},
    };

    const profile: ConnectionProfile = {
      dbType: params.dbType,
      cli: params.cli ?? DB_CLI_MAP[params.dbType],
      connection: {
        host: params.host,
        database: params.database,
      },
    };

    if (params.port !== undefined) profile.connection.port = params.port;
    if (params.username !== undefined) profile.connection.username = params.username;
    if (params.password !== undefined) profile.connection.password = params.password;

    if (params.timeoutSeconds !== undefined || params.maxRows !== undefined) {
      profile.limits = {
        timeoutSeconds: params.timeoutSeconds ?? DEFAULT_LIMITS.timeoutSeconds,
        maxRows: params.maxRows ?? DEFAULT_LIMITS.maxRows,
      };
    }

    config.profiles[params.profileName] = profile;

    // Set as active if it's the first profile
    if (!existing) {
      config.activeProfile = params.profileName;
    }

    this.save(config);
    return config;
  }

  setActiveProfile(profileName: string): ConfigFile {
    const config = this.load();
    if (!config) {
      throw new Error('No configuration file found. Use initConfig() to create one.');
    }

    if (!config.profiles[profileName]) {
      throw new Error(`Profile "${profileName}" not found. Available profiles: ${Object.keys(config.profiles).join(', ')}`);
    }

    config.activeProfile = profileName;
    this.save(config);
    return config;
  }

  getActiveProfile(): ConnectionProfile | null {
    const config = this.load();
    if (!config) return null;
    return config.profiles[config.activeProfile] ?? null;
  }

  getProfile(name: string): ConnectionProfile | null {
    const config = this.load();
    if (!config) return null;
    return config.profiles[name] ?? null;
  }
}
