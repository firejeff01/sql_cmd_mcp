import { describe, it, expect } from 'vitest';
import { CliManager } from '../src/cli/CliManager.js';

describe('CliManager（CLI 工具管理）', () => {
  const cliManager = new CliManager();

  describe('CLI 偵測', () => {
    it('detectAllClis() 回傳所有 5 種資料庫的狀態', async () => {
      const statuses = await cliManager.detectAllClis();
      expect(statuses).toHaveLength(5);

      const dbTypes = statuses.map(s => s.dbType);
      expect(dbTypes).toContain('mssql');
      expect(dbTypes).toContain('mysql');
      expect(dbTypes).toContain('mariadb');
      expect(dbTypes).toContain('postgresql');
      expect(dbTypes).toContain('oracle');
    });

    it('每個 CLI 狀態包含 installed 欄位', async () => {
      const statuses = await cliManager.detectAllClis();
      for (const status of statuses) {
        expect(typeof status.installed).toBe('boolean');
        expect(status.cli).toBeDefined();
        expect(status.dbType).toBeDefined();
      }
    });

    it('已安裝的 CLI 回傳 path', async () => {
      const statuses = await cliManager.detectAllClis();
      for (const status of statuses) {
        if (status.installed) {
          expect(status.path).toBeDefined();
          expect(status.path!.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('安裝指引', () => {
    it('取得 mssql 安裝指引包含 windows/linux/macos', () => {
      const instructions = cliManager.getInstallInstructions('mssql');
      expect(instructions.dbType).toBe('mssql');
      expect(instructions.cli).toBe('sqlcmd');
      expect(instructions.instructions).toHaveProperty('windows');
      expect(instructions.instructions).toHaveProperty('linux');
      expect(instructions.instructions).toHaveProperty('macos');
    });

    it('Windows 安裝指引包含 winget', () => {
      const instructions = cliManager.getInstallInstructions('mssql');
      expect(instructions.instructions.windows).toContain('winget install Microsoft.SQLCMD');
    });

    it('Linux 安裝指引包含 apt', () => {
      const instructions = cliManager.getInstallInstructions('mssql');
      expect(instructions.instructions.linux).toContain('sudo apt install mssql-tools');
    });

    it('每種資料庫類型都有安裝指引', () => {
      const dbTypes: Array<'mssql' | 'mysql' | 'mariadb' | 'postgresql' | 'oracle'> = [
        'mssql', 'mysql', 'mariadb', 'postgresql', 'oracle',
      ];

      for (const dbType of dbTypes) {
        const instructions = cliManager.getInstallInstructions(dbType);
        expect(instructions.dbType).toBe(dbType);
        expect(Object.keys(instructions.instructions).length).toBeGreaterThanOrEqual(3);
      }
    });
  });
});
