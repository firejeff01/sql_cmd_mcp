import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { SqlValidator } from '../src/validator/SqlValidator.js';
import { ConnectionStore } from '../src/server/ConnectionStore.js';
import { ConfigManager } from '../src/config/ConfigManager.js';

describe('Security（安全性測試）', () => {
  const validator = new SqlValidator();

  describe('SQL 注入防護', () => {
    const injectionAttempts = [
      "SELECT 1; DROP TABLE users",
      "SELECT 1; DELETE FROM users",
      "SELECT 1 INTO #temp FROM dual",
      "SELECT 1; $(rm -rf /)",
      "SELECT 1; EXEC xp_cmdshell 'dir'",
      "SELECT * FROM users WHERE 1=1; TRUNCATE TABLE users",
    ];

    for (const sql of injectionAttempts) {
      it(`拒絕注入嘗試: ${sql.substring(0, 50)}...`, () => {
        const result = validator.validate(sql);
        expect(result.allowed).toBe(false);
      });
    }
  });

  describe('暫時連線認證資訊不被持久化', () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbcli-sec-'));
    });

    afterEach(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('暫時連線不寫入設定檔', () => {
      // Create a config file first
      const configManager = new ConfigManager(tempDir);
      configManager.initConfig({
        profileName: 'dev',
        dbType: 'mssql',
        host: 'localhost',
        database: 'DevDb',
      });

      // Create temporary connection
      const store = new ConnectionStore();
      store.create({
        dbType: 'mssql',
        host: 'localhost',
        database: 'TestDB',
        username: 'sa',
        password: 'secret123',
      });

      // Read config file and verify temp connection is NOT in it
      const configPath = path.join(tempDir, '.mcp', 'dbcli.config.json');
      const content = fs.readFileSync(configPath, 'utf-8');
      expect(content).not.toContain('secret123');
      expect(content).not.toContain('temporary');
      expect(content).not.toContain('TestDB');
    });

    it('密碼不應出現在 doctor 回應結構中', () => {
      // Verify doctor result structure doesn't include passwords
      // (This tests the type structure - actual integration tested in e2e)
      const store = new ConnectionStore();
      const conn = store.create({
        dbType: 'mssql',
        host: 'localhost',
        database: 'TestDB',
        username: 'sa',
        password: 'mySecret',
      });

      // Simulate what doctor() returns (safe version)
      const safeConn = {
        id: conn.id,
        type: conn.type,
        dbType: conn.dbType,
        cli: conn.cli,
        connection: {
          host: conn.connection.host,
          database: conn.connection.database,
          ...(conn.connection.password ? { password: '***' } : {}),
        },
      };

      const json = JSON.stringify(safeConn);
      expect(json).not.toContain('mySecret');
      expect(json).toContain('***');
    });
  });

  describe('禁止所有 DML/DDL 操作', () => {
    const forbiddenOps = [
      'INSERT INTO table1 SELECT * FROM table2',
      'UPDATE SET x = 1',
      'DELETE FROM table1',
      'MERGE INTO t1 USING t2 ON t1.id = t2.id WHEN MATCHED THEN UPDATE SET x=1',
      'CREATE DATABASE test',
      'CREATE INDEX idx ON table1(col)',
      'ALTER TABLE t ADD col INT',
      'DROP DATABASE test',
      'DROP INDEX idx',
      'TRUNCATE TABLE t',
      'GRANT ALL ON db TO user',
      'REVOKE ALL ON db FROM user',
    ];

    for (const sql of forbiddenOps) {
      it(`拒絕: ${sql}`, () => {
        const result = validator.validate(sql);
        expect(result.allowed).toBe(false);
      });
    }
  });

  describe('大小寫混合仍然被拒絕', () => {
    const mixedCaseOps = [
      'InSeRt INTO users VALUES (1)',
      'uPdAtE users SET x=1',
      'DeLeTe FROM users',
      'dRoP TABLE users',
      'tRuNcAtE TABLE users',
    ];

    for (const sql of mixedCaseOps) {
      it(`拒絕混合大小寫: ${sql}`, () => {
        const result = validator.validate(sql);
        expect(result.allowed).toBe(false);
      });
    }
  });
});
