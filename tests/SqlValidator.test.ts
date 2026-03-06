import { describe, it, expect } from 'vitest';
import { SqlValidator } from '../src/validator/SqlValidator.js';

describe('SqlValidator', () => {
  const validator = new SqlValidator();

  // ─── 允許的查詢 ───────────────────────────────────────────

  describe('允許的 SELECT 查詢', () => {
    it('允許基本 SELECT', () => {
      const result = validator.validate('SELECT * FROM users LIMIT 10');
      expect(result.allowed).toBe(true);
    });

    it('允許帶 WHERE 的 SELECT', () => {
      const result = validator.validate('SELECT id, name FROM users WHERE id = 1');
      expect(result.allowed).toBe(true);
    });

    it('允許帶結尾分號的 SELECT', () => {
      const result = validator.validate('SELECT * FROM users;');
      expect(result.allowed).toBe(true);
    });

    it('允許帶空白前綴的 SELECT', () => {
      const result = validator.validate('  SELECT * FROM users');
      expect(result.allowed).toBe(true);
    });

    it('允許小寫 select', () => {
      const result = validator.validate('select * from users');
      expect(result.allowed).toBe(true);
    });
  });

  describe('允許的 WITH...SELECT (CTE) 查詢', () => {
    it('允許基本 CTE', () => {
      const result = validator.validate(
        'WITH cte AS (SELECT * FROM orders) SELECT * FROM cte'
      );
      expect(result.allowed).toBe(true);
    });

    it('允許多層 CTE', () => {
      const result = validator.validate(
        'WITH a AS (SELECT 1 AS x), b AS (SELECT x FROM a) SELECT * FROM b'
      );
      expect(result.allowed).toBe(true);
    });
  });

  describe('允許的 EXPLAIN SELECT 查詢', () => {
    it('允許 EXPLAIN SELECT', () => {
      const result = validator.validate('EXPLAIN SELECT * FROM users');
      expect(result.allowed).toBe(true);
    });

    it('允許 EXPLAIN ANALYZE SELECT', () => {
      const result = validator.validate('EXPLAIN ANALYZE SELECT * FROM users');
      expect(result.allowed).toBe(true);
    });
  });

  // ─── 禁止的操作 ───────────────────────────────────────────

  describe('拒絕禁止的 SQL 操作', () => {
    const forbiddenQueries = [
      { sql: "INSERT INTO users VALUES (1, 'test')", keyword: 'INSERT' },
      { sql: "UPDATE users SET name = 'test'", keyword: 'UPDATE' },
      { sql: 'DELETE FROM users WHERE id = 1', keyword: 'DELETE' },
      { sql: 'MERGE INTO users USING source ON id=id', keyword: 'MERGE' },
      { sql: 'CREATE TABLE test (id INT)', keyword: 'CREATE' },
      { sql: 'ALTER TABLE users ADD column1 INT', keyword: 'ALTER' },
      { sql: 'DROP TABLE users', keyword: 'DROP' },
      { sql: 'TRUNCATE TABLE users', keyword: 'TRUNCATE' },
      { sql: 'EXEC sp_help', keyword: 'EXEC' },
      { sql: 'EXECUTE sp_help', keyword: 'EXECUTE' },
      { sql: 'CALL procedure_name()', keyword: 'CALL' },
      { sql: 'GRANT SELECT ON users TO public', keyword: 'GRANT' },
      { sql: 'REVOKE SELECT ON users FROM public', keyword: 'REVOKE' },
    ];

    for (const { sql, keyword } of forbiddenQueries) {
      it(`拒絕 ${keyword} 語句: ${sql}`, () => {
        const result = validator.validate(sql);
        expect(result.allowed).toBe(false);
        expect(result.reason).toBeDefined();
      });
    }
  });

  // ─── 多語句查詢 ───────────────────────────────────────────

  describe('拒絕多語句查詢', () => {
    it('拒絕分號分隔的多條 SQL', () => {
      const result = validator.validate('SELECT 1; DROP TABLE users');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Multi-statement');
    });

    it('拒絕 SELECT 後跟 INSERT', () => {
      const result = validator.validate('SELECT 1; INSERT INTO users VALUES (1)');
      expect(result.allowed).toBe(false);
    });

    it('允許結尾有分號但無後續語句', () => {
      const result = validator.validate('SELECT * FROM users;');
      expect(result.allowed).toBe(true);
    });

    it('允許結尾分號後只有空白', () => {
      const result = validator.validate('SELECT * FROM users;  ');
      expect(result.allowed).toBe(true);
    });
  });

  // ─── Fail-closed 原則 ─────────────────────────────────────

  describe('fail-closed 原則', () => {
    it('拒絕無法辨識的 SQL', () => {
      const result = validator.validate('THIS IS NOT VALID SQL AT ALL !!!');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('拒絕空字串', () => {
      const result = validator.validate('');
      expect(result.allowed).toBe(false);
    });

    it('拒絕純空白', () => {
      const result = validator.validate('   ');
      expect(result.allowed).toBe(false);
    });

    it('拒絕 null/undefined 輸入', () => {
      const result = validator.validate(null as unknown as string);
      expect(result.allowed).toBe(false);
    });
  });

  // ─── 安全性：Shell 注入防護 ──────────────────────────────

  describe('安全性', () => {
    it('拒絕包含 shell 注入的 SQL', () => {
      const result = validator.validate('SELECT 1; $(rm -rf /)');
      expect(result.allowed).toBe(false);
    });

    it('拒絕 UNION 配合 DML 的注入嘗試', () => {
      const result = validator.validate("SELECT 1; DELETE FROM users WHERE '1'='1'");
      expect(result.allowed).toBe(false);
    });
  });
});
