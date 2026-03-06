import { describe, it, expect, beforeEach } from 'vitest';
import { ConnectionStore } from '../src/server/ConnectionStore.js';

describe('ConnectionStore（暫時連線管理）', () => {
  let store: ConnectionStore;

  beforeEach(() => {
    store = new ConnectionStore();
  });

  describe('建立暫時連線', () => {
    it('使用必填欄位建立暫時連線', () => {
      const conn = store.create({
        dbType: 'mssql',
        host: 'localhost',
        database: 'TestDB',
      });

      expect(conn.type).toBe('temporary');
      expect(conn.dbType).toBe('mssql');
      expect(conn.cli).toBe('sqlcmd');
      expect(conn.connection.host).toBe('localhost');
      expect(conn.connection.database).toBe('TestDB');
      expect(conn.id).toBeDefined();
    });

    it('使用完整欄位建立暫時連線', () => {
      const conn = store.create({
        dbType: 'mssql',
        host: 'localhost',
        port: 1433,
        database: 'TestDB',
        username: 'sa',
        password: 'pass123',
      });

      expect(conn.connection.port).toBe(1433);
      expect(conn.connection.username).toBe('sa');
      expect(conn.connection.password).toBe('pass123');
    });

    it('自動對應 dbType 到 cli 工具', () => {
      const cases: Array<{ dbType: 'mssql' | 'mysql' | 'mariadb' | 'postgresql' | 'oracle'; expectedCli: string }> = [
        { dbType: 'mssql', expectedCli: 'sqlcmd' },
        { dbType: 'mysql', expectedCli: 'mysql' },
        { dbType: 'mariadb', expectedCli: 'mariadb' },
        { dbType: 'postgresql', expectedCli: 'psql' },
        { dbType: 'oracle', expectedCli: 'sqlplus' },
      ];

      for (const { dbType, expectedCli } of cases) {
        const conn = store.create({ dbType, host: 'localhost', database: 'db' });
        expect(conn.cli).toBe(expectedCli);
      }
    });
  });

  describe('查詢暫時連線', () => {
    it('透過 ID 取得暫時連線', () => {
      const conn = store.create({ dbType: 'mssql', host: 'localhost', database: 'TestDB' });
      const found = store.get(conn.id);
      expect(found).toBeDefined();
      expect(found!.id).toBe(conn.id);
    });

    it('不存在的 ID 回傳 undefined', () => {
      const found = store.get('non-existent-id');
      expect(found).toBeUndefined();
    });

    it('取得第一個暫時連線', () => {
      store.create({ dbType: 'mssql', host: 'host1', database: 'db1' });
      store.create({ dbType: 'mysql', host: 'host2', database: 'db2' });
      const first = store.getFirst();
      expect(first).toBeDefined();
      expect(first!.connection.host).toBe('host1');
    });
  });

  describe('清除暫時連線', () => {
    it('clear() 清除所有暫時連線', () => {
      store.create({ dbType: 'mssql', host: 'localhost', database: 'db1' });
      store.create({ dbType: 'mysql', host: 'localhost', database: 'db2' });
      expect(store.size).toBe(2);

      store.clear();
      expect(store.size).toBe(0);
      expect(store.getFirst()).toBeUndefined();
    });

    it('清除後先前的 ID 查詢回傳 undefined', () => {
      const conn = store.create({ dbType: 'mssql', host: 'localhost', database: 'TestDB' });
      store.clear();
      expect(store.get(conn.id)).toBeUndefined();
    });
  });

  describe('暫時連線僅存於記憶體', () => {
    it('暫時連線物件不包含任何檔案路徑資訊', () => {
      const conn = store.create({
        dbType: 'mssql',
        host: 'localhost',
        database: 'TestDB',
        username: 'sa',
        password: 'secret',
      });
      // Verify the object structure - no file paths
      const json = JSON.stringify(conn);
      expect(json).not.toContain('.mcp');
      expect(json).not.toContain('config.json');
    });
  });
});
