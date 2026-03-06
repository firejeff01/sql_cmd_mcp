import { TemporaryConnection, DbType, DB_CLI_MAP, ConnectionInfo } from '../types.js';
import { randomUUID } from 'node:crypto';

export class ConnectionStore {
  private connections = new Map<string, TemporaryConnection>();

  create(params: {
    dbType: DbType;
    host: string;
    port?: number;
    database: string;
    username?: string;
    password?: string;
  }): TemporaryConnection {
    const id = randomUUID();
    const conn: TemporaryConnection = {
      id,
      type: 'temporary',
      dbType: params.dbType,
      cli: DB_CLI_MAP[params.dbType],
      connection: {
        host: params.host,
        database: params.database,
      },
    };

    if (params.port !== undefined) conn.connection.port = params.port;
    if (params.username !== undefined) conn.connection.username = params.username;
    if (params.password !== undefined) conn.connection.password = params.password;

    this.connections.set(id, conn);
    return conn;
  }

  get(id: string): TemporaryConnection | undefined {
    return this.connections.get(id);
  }

  getFirst(): TemporaryConnection | undefined {
    const first = this.connections.values().next();
    return first.done ? undefined : first.value;
  }

  getAll(): TemporaryConnection[] {
    return Array.from(this.connections.values());
  }

  clear(): void {
    this.connections.clear();
  }

  get size(): number {
    return this.connections.size;
  }
}
