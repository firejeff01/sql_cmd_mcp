import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { ProjectScanner } from '../src/scanner/ProjectScanner.js';

describe('ProjectScanner（專案資料庫設定掃描）', () => {
  let tempDir: string;
  let scanner: ProjectScanner;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbcli-scan-'));
    scanner = new ProjectScanner();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('從 .env 偵測資料庫設定', () => {
    it('偵測 DB_HOST + DB_NAME 格式', async () => {
      fs.writeFileSync(path.join(tempDir, '.env'), [
        'DB_HOST=localhost',
        'DB_NAME=mydb',
        'DB_PORT=5432',
        'DB_TYPE=postgres',
      ].join('\n'));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].host).toBe('localhost');
      expect(configs[0].database).toBe('mydb');
      expect(configs[0].dbType).toBe('postgresql');
    });

    it('偵測 DATABASE_URL 連線字串', async () => {
      fs.writeFileSync(path.join(tempDir, '.env'), 'DATABASE_URL=postgres://user:pass@dbhost:5432/proddb');

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].host).toBe('dbhost');
      expect(configs[0].port).toBe(5432);
      expect(configs[0].database).toBe('proddb');
      expect(configs[0].dbType).toBe('postgresql');
    });

    it('偵測 .env.development 變體', async () => {
      fs.writeFileSync(path.join(tempDir, '.env.development'), 'DATABASE_URL=mysql://user:pass@localhost:3306/devdb');

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('mysql');
    });
  });

  describe('從 appsettings.json 偵測資料庫設定', () => {
    it('偵測 ADO.NET 連線字串', async () => {
      fs.writeFileSync(path.join(tempDir, 'appsettings.json'), JSON.stringify({
        ConnectionStrings: {
          DefaultConnection: 'Server=localhost,1433;Database=ExampleDB;User Id=sa;Password=pass;',
        },
      }));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('mssql');
      expect(configs[0].host).toBe('localhost');
      expect(configs[0].port).toBe(1433);
      expect(configs[0].database).toBe('ExampleDB');
    });
  });

  describe('從 application.properties 偵測資料庫設定', () => {
    it('偵測 JDBC URL', async () => {
      fs.writeFileSync(path.join(tempDir, 'application.properties'),
        'spring.datasource.url=jdbc:mysql://dbhost:3306/springdb');

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('mysql');
      expect(configs[0].host).toBe('dbhost');
      expect(configs[0].database).toBe('springdb');
    });
  });

  describe('從 application.yml 偵測資料庫設定', () => {
    it('偵測 Spring datasource URL', async () => {
      fs.writeFileSync(path.join(tempDir, 'application.yml'), [
        'spring:',
        '  datasource:',
        '    url: jdbc:postgresql://pghost:5432/springdb',
      ].join('\n'));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('postgresql');
      expect(configs[0].host).toBe('pghost');
    });
  });

  describe('從 docker-compose.yml 偵測資料庫設定', () => {
    it('偵測 MySQL image', async () => {
      fs.writeFileSync(path.join(tempDir, 'docker-compose.yml'), [
        'version: "3"',
        'services:',
        '  db:',
        '    image: mysql:8.0',
        '    ports:',
        '      - "3306:3306"',
        '    environment:',
        '      MYSQL_DATABASE: myapp',
      ].join('\n'));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('mysql');
      expect(configs[0].host).toBe('localhost');
    });

    it('偵測 PostgreSQL image', async () => {
      fs.writeFileSync(path.join(tempDir, 'docker-compose.yml'), [
        'version: "3"',
        'services:',
        '  db:',
        '    image: postgres:15',
        '    environment:',
        '      POSTGRES_DB: myapp',
      ].join('\n'));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('postgresql');
    });

    it('偵測 MSSQL image', async () => {
      fs.writeFileSync(path.join(tempDir, 'docker-compose.yml'), [
        'services:',
        '  sqlserver:',
        '    image: mcr.microsoft.com/mssql/server:2022-latest',
        '    ports:',
        '      - "1433:1433"',
      ].join('\n'));

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBeGreaterThan(0);
      expect(configs[0].dbType).toBe('mssql');
    });
  });

  describe('專案中無任何資料庫設定檔', () => {
    it('回傳空陣列', async () => {
      const configs = await scanner.scan(tempDir);
      expect(configs).toEqual([]);
    });
  });

  describe('每筆設定包含必要欄位', () => {
    it('回傳 dbType, host, port, database, source', async () => {
      fs.writeFileSync(path.join(tempDir, '.env'), 'DATABASE_URL=mysql://localhost:3306/testdb');

      const configs = await scanner.scan(tempDir);
      expect(configs.length).toBe(1);
      const config = configs[0];
      expect(config).toHaveProperty('dbType');
      expect(config).toHaveProperty('host');
      expect(config).toHaveProperty('port');
      expect(config).toHaveProperty('database');
      expect(config).toHaveProperty('source');
    });
  });
});
