import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { ConfigManager } from '../src/config/ConfigManager.js';

describe('ConfigManager（設定檔管理）', () => {
  let tempDir: string;
  let configManager: ConfigManager;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbcli-test-'));
    configManager = new ConfigManager(tempDir);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('建立設定檔與 Profile', () => {
    it('無設定檔時 configExists() 回傳 false', () => {
      expect(configManager.configExists()).toBe(false);
    });

    it('建立設定檔與第一個 Profile', () => {
      const config = configManager.initConfig({
        profileName: 'dev',
        dbType: 'mssql',
        cli: 'sqlcmd',
        host: 'localhost',
        port: 1433,
        database: 'ExampleDb',
        username: 'app',
      });

      expect(configManager.configExists()).toBe(true);
      expect(config.version).toBe(1);
      expect(config.activeProfile).toBe('dev');
      expect(config.profiles['dev']).toBeDefined();
      expect(config.profiles['dev'].dbType).toBe('mssql');
      expect(config.profiles['dev'].cli).toBe('sqlcmd');
      expect(config.profiles['dev'].connection.host).toBe('localhost');
      expect(config.profiles['dev'].connection.port).toBe(1433);
      expect(config.profiles['dev'].connection.database).toBe('ExampleDb');
      expect(config.profiles['dev'].connection.username).toBe('app');
    });

    it('設定檔 JSON 寫入磁碟且可讀取', () => {
      configManager.initConfig({
        profileName: 'dev',
        dbType: 'mssql',
        host: 'localhost',
        database: 'TestDb',
      });

      const filePath = path.join(tempDir, '.mcp', 'dbcli.config.json');
      expect(fs.existsSync(filePath)).toBe(true);

      const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      expect(content.version).toBe(1);
      expect(content.profiles.dev).toBeDefined();
    });
  });

  describe('Profile 含 limits', () => {
    it('建立含 timeoutSeconds 與 maxRows 的 Profile', () => {
      const config = configManager.initConfig({
        profileName: 'prod',
        dbType: 'mssql',
        host: 'db.example.com',
        database: 'ProdDb',
        timeoutSeconds: 30,
        maxRows: 500,
      });

      expect(config.profiles['prod'].limits).toBeDefined();
      expect(config.profiles['prod'].limits!.timeoutSeconds).toBe(30);
      expect(config.profiles['prod'].limits!.maxRows).toBe(500);
    });
  });

  describe('設定作用中 Profile', () => {
    it('切換 activeProfile', () => {
      configManager.initConfig({
        profileName: 'dev',
        dbType: 'mssql',
        host: 'localhost',
        database: 'DevDb',
      });

      configManager.initConfig({
        profileName: 'staging',
        dbType: 'mssql',
        host: 'staging-host',
        database: 'StagingDb',
      });

      const config = configManager.setActiveProfile('staging');
      expect(config.activeProfile).toBe('staging');
    });

    it('切換到不存在的 Profile 時拋出錯誤', () => {
      configManager.initConfig({
        profileName: 'dev',
        dbType: 'mssql',
        host: 'localhost',
        database: 'DevDb',
      });

      expect(() => configManager.setActiveProfile('nonexistent')).toThrow();
    });

    it('無設定檔時呼叫 setActiveProfile 拋出錯誤', () => {
      expect(() => configManager.setActiveProfile('dev')).toThrow();
    });
  });

  describe('取得 Profile', () => {
    it('取得作用中 Profile', () => {
      configManager.initConfig({
        profileName: 'dev',
        dbType: 'mysql',
        host: 'localhost',
        database: 'mydb',
      });

      const profile = configManager.getActiveProfile();
      expect(profile).toBeDefined();
      expect(profile!.dbType).toBe('mysql');
      expect(profile!.cli).toBe('mysql');
    });

    it('無設定檔時 getActiveProfile 回傳 null', () => {
      expect(configManager.getActiveProfile()).toBeNull();
    });
  });
});
