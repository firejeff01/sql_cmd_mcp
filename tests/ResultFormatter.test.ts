import { describe, it, expect } from 'vitest';
import { ResultFormatter } from '../src/formatter/ResultFormatter.js';

describe('ResultFormatter（查詢結果格式化）', () => {
  const formatter = new ResultFormatter();

  describe('成功的查詢結果', () => {
    it('解析 Tab 分隔的查詢結果', () => {
      const execResult = {
        stdout: 'id\tname\temail\n1\tAlice\talice@test.com\n2\tBob\tbob@test.com',
        stderr: '',
        exitCode: 0,
      };

      const result = formatter.format(execResult);
      expect(result.success).toBe(true);
      expect(result.columns).toEqual(['id', 'name', 'email']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows![0]).toEqual({ id: '1', name: 'Alice', email: 'alice@test.com' });
      expect(result.rows![1]).toEqual({ id: '2', name: 'Bob', email: 'bob@test.com' });
      expect(result.rowCount).toBe(2);
    });

    it('空結果回傳空陣列', () => {
      const result = formatter.format({ stdout: '', stderr: '', exitCode: 0 });
      expect(result.success).toBe(true);
      expect(result.columns).toEqual([]);
      expect(result.rows).toEqual([]);
      expect(result.rowCount).toBe(0);
    });

    it('NULL 值轉換為 null', () => {
      const result = formatter.format({
        stdout: 'id\tname\n1\tNULL',
        stderr: '',
        exitCode: 0,
      });
      expect(result.rows![0].name).toBeNull();
    });
  });

  describe('maxRows 限制', () => {
    it('結果筆數超過 maxRows 時被截斷', () => {
      const lines = ['id\tname'];
      for (let i = 1; i <= 10; i++) {
        lines.push(`${i}\tuser${i}`);
      }

      const result = formatter.format(
        { stdout: lines.join('\n'), stderr: '', exitCode: 0 },
        { timeoutSeconds: 30, maxRows: 5 },
      );

      expect(result.success).toBe(true);
      expect(result.rowCount).toBe(5);
      expect(result.truncated).toBe(true);
    });

    it('結果筆數未超過 maxRows 時不截斷', () => {
      const result = formatter.format(
        { stdout: 'id\n1\n2\n3', stderr: '', exitCode: 0 },
        { timeoutSeconds: 30, maxRows: 500 },
      );

      expect(result.truncated).toBe(false);
      expect(result.rowCount).toBe(3);
    });
  });

  describe('錯誤處理', () => {
    it('CLI 執行失敗回傳錯誤', () => {
      const result = formatter.format({
        stdout: '',
        stderr: 'Connection refused',
        exitCode: 1,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection refused');
    });

    it('查詢超時回傳超時錯誤', () => {
      const result = formatter.format({
        stdout: '',
        stderr: 'Query timed out after 30 seconds',
        exitCode: 124,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('timed out');
    });
  });
});
