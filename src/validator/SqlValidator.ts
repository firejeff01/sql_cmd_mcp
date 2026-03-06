export interface ValidationResult {
  allowed: boolean;
  reason?: string;
}

const FORBIDDEN_KEYWORDS = [
  'INSERT', 'UPDATE', 'DELETE', 'MERGE',
  'CREATE', 'ALTER', 'DROP', 'TRUNCATE',
  'EXEC', 'EXECUTE', 'CALL',
  'GRANT', 'REVOKE',
];

export class SqlValidator {
  validate(sql: string): ValidationResult {
    if (!sql || typeof sql !== 'string') {
      return { allowed: false, reason: 'SQL query is empty or not a string' };
    }

    const trimmed = sql.trim();
    if (trimmed.length === 0) {
      return { allowed: false, reason: 'SQL query is empty' };
    }

    // Check for multi-statement queries (semicolon followed by non-whitespace content)
    if (this.isMultiStatement(trimmed)) {
      return { allowed: false, reason: 'Multi-statement queries are not allowed' };
    }

    // Remove trailing semicolon for analysis
    const normalized = trimmed.replace(/;\s*$/, '').trim();

    // Try to determine the statement type
    const upperSql = normalized.toUpperCase();

    // Remove leading comments and whitespace for keyword detection
    const cleanedUpper = this.removeComments(upperSql).trim();

    // Check for forbidden keywords at the start
    for (const keyword of FORBIDDEN_KEYWORDS) {
      const pattern = new RegExp(`^${keyword}\\b`, 'i');
      if (pattern.test(cleanedUpper)) {
        return { allowed: false, reason: `${keyword} statements are not allowed. Only SELECT queries are permitted.` };
      }
    }

    // Allow: SELECT, WITH ... SELECT, EXPLAIN SELECT
    if (/^SELECT\b/i.test(cleanedUpper)) {
      // Reject SELECT INTO (creates a table)
      if (/\bINTO\s+[#@\w]/i.test(normalized)) {
        return { allowed: false, reason: 'SELECT INTO is not allowed as it creates data' };
      }
      return { allowed: true };
    }

    if (/^WITH\b/i.test(cleanedUpper)) {
      // Verify it ends with a SELECT
      if (this.containsSelectAfterCTE(normalized)) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'WITH (CTE) must be followed by a SELECT statement' };
    }

    if (/^EXPLAIN\b/i.test(cleanedUpper)) {
      // Verify EXPLAIN is followed by SELECT
      const afterExplain = cleanedUpper.replace(/^EXPLAIN\s+(ANALYZE\s+)?/i, '').trim();
      if (/^SELECT\b/i.test(afterExplain) || /^WITH\b/i.test(afterExplain)) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'EXPLAIN must be followed by a SELECT statement' };
    }

    // Fail-closed: anything we can't identify as SELECT is rejected
    return { allowed: false, reason: 'Only SELECT, WITH...SELECT, and EXPLAIN SELECT queries are allowed' };
  }

  private isMultiStatement(sql: string): boolean {
    // Find semicolons that are not inside strings
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let escaped = false;

    for (let i = 0; i < sql.length; i++) {
      const char = sql[i];

      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === '\\') {
        escaped = true;
        continue;
      }

      if (char === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
        continue;
      }

      if (char === '"' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
        continue;
      }

      if (char === ';' && !inSingleQuote && !inDoubleQuote) {
        // Check if there's meaningful content after this semicolon
        const remaining = sql.substring(i + 1).trim();
        if (remaining.length > 0) {
          return true;
        }
      }
    }

    return false;
  }

  private removeComments(sql: string): string {
    // Remove single-line comments (-- ...)
    let result = sql.replace(/--[^\n]*/g, '');
    // Remove multi-line comments (/* ... */)
    result = result.replace(/\/\*[\s\S]*?\*\//g, '');
    return result;
  }

  private containsSelectAfterCTE(sql: string): boolean {
    // Simple check: after WITH ... AS (...), there should be a SELECT
    // Find the last closing paren of the CTE definitions, then check for SELECT
    let depth = 0;
    let foundAs = false;
    let afterCTE = false;
    const upper = sql.toUpperCase();

    for (let i = 0; i < upper.length; i++) {
      if (upper[i] === '(') {
        if (foundAs) depth++;
      } else if (upper[i] === ')') {
        if (foundAs) {
          depth--;
          if (depth === 0) {
            // Check remaining content for SELECT
            const remaining = upper.substring(i + 1).trim();
            // Could have another CTE or a final SELECT
            if (/^,/.test(remaining)) {
              foundAs = false; // Another CTE coming
              continue;
            }
            if (/^SELECT\b/.test(remaining)) {
              return true;
            }
            // Might not be the end yet
          }
        }
      } else if (!afterCTE && /\bAS\b/.test(upper.substring(i, i + 4)) && (i === 0 || /\s/.test(upper[i - 1]))) {
        const nextChar = upper[i + 2];
        if (nextChar === undefined || /[\s(]/.test(nextChar)) {
          foundAs = true;
          i += 1; // skip "AS"
        }
      }
    }

    // Fallback: just check if SELECT appears after WITH
    return /\bSELECT\b/i.test(sql.substring(sql.toUpperCase().indexOf(')')));
  }
}
