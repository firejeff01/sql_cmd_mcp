import { QueryResult, ProfileLimits, DEFAULT_LIMITS } from '../types.js';
import { ExecutionResult } from '../cli/CliExecutor.js';

export class ResultFormatter {
  format(execResult: ExecutionResult, limits?: ProfileLimits): QueryResult {
    if (execResult.exitCode === 124) {
      return {
        success: false,
        error: execResult.stderr || `Query timed out after ${(limits ?? DEFAULT_LIMITS).timeoutSeconds} seconds`,
      };
    }

    if (execResult.exitCode !== 0) {
      return {
        success: false,
        error: execResult.stderr || `CLI exited with code ${execResult.exitCode}`,
      };
    }

    const output = execResult.stdout.trim();
    if (!output) {
      return {
        success: true,
        columns: [],
        rows: [],
        rowCount: 0,
        truncated: false,
      };
    }

    return this.parseTabSeparated(output, limits);
  }

  private parseTabSeparated(output: string, limits?: ProfileLimits): QueryResult {
    const lines = output.split('\n').filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      return { success: true, columns: [], rows: [], rowCount: 0, truncated: false };
    }

    // First line is headers
    const columns = lines[0].split('\t').map(col => col.trim());
    const maxRows = (limits ?? DEFAULT_LIMITS).maxRows;
    const dataLines = lines.slice(1);
    const truncated = dataLines.length > maxRows;
    const limitedLines = truncated ? dataLines.slice(0, maxRows) : dataLines;

    const rows = limitedLines.map(line => {
      const values = line.split('\t').map(v => v.trim());
      const row: Record<string, unknown> = {};
      columns.forEach((col, i) => {
        const val = values[i] ?? null;
        row[col] = val === 'NULL' ? null : val;
      });
      return row;
    });

    return {
      success: true,
      columns,
      rows,
      rowCount: rows.length,
      truncated,
    };
  }
}
