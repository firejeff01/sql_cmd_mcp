# DB Script Runner MCP Server -- Requirements Specification

Version: 2.0 (Requirements Edition) Date: 2026-03-06

------------------------------------------------------------------------

# 1. Overview

## 1.1 Background

Development teams often interact with multiple databases such as:

-   SQL Server
-   MySQL / MariaDB
-   PostgreSQL
-   Oracle
-   MongoDB (future consideration)

Each database uses different CLI tools (`sqlcmd`, `mysql`, `psql`,
etc.).\
Developers frequently need to:

-   run quick queries
-   inspect data
-   debug application behavior

However environments differ, and CLI tools or connection configurations
are often missing.

This project defines a **Model Context Protocol (MCP) Server** that
provides a unified, safe, AI‑friendly interface for executing
**read‑only database queries** across multiple databases.

The server must integrate with AI development tools such as:

-   Claude Code
-   Codex CLI
-   Cursor
-   VS Code
-   GitHub Copilot
-   Visual Studio 2026

------------------------------------------------------------------------

# 2. Objectives

The MCP Server must provide the following capabilities:

1.  Detect database configuration from project files
2.  Detect required database CLI tools
3.  Guide users to install missing CLI tools
4.  Allow users to create configuration profiles
5.  Support **temporary (ephemeral) database connections**
6.  Execute database queries through CLI tools
7.  Enforce **strict SELECT‑only query execution**
8.  Provide structured results for AI agents
9.  Start successfully even when dependencies are missing

------------------------------------------------------------------------

# 3. Scope

## 3.1 In Scope

-   Database configuration detection
-   CLI detection
-   CLI installation guidance
-   Configuration file management
-   Temporary connections
-   SELECT query execution
-   MCP protocol integration
-   AI IDE integration

## 3.2 Out of Scope

The system must **never allow data modification**.

The following SQL commands are explicitly forbidden:

-   INSERT
-   UPDATE
-   DELETE
-   MERGE
-   CREATE
-   ALTER
-   DROP
-   TRUNCATE
-   EXEC
-   CALL
-   Stored Procedures
-   Transactions

------------------------------------------------------------------------

# 4. Supported Databases

  Database     CLI
  ------------ -----------------
  SQL Server   sqlcmd
  MySQL        mysql
  MariaDB      mariadb
  PostgreSQL   psql
  Oracle       sqlplus / sqlcl

------------------------------------------------------------------------

# 5. System Architecture

High Level Architecture

AI Client\
↓ MCP Protocol\
MCP Server Core\
↓\
Modules: - Project Scanner - CLI Manager - Config Manager - SQL
Validator - CLI Executor - Result Formatter

------------------------------------------------------------------------

# 6. Core Modules

## MCP Server Core

Responsibilities

-   MCP tool routing
-   lifecycle management
-   logging
-   error handling

------------------------------------------------------------------------

## Project Scanner

Detects database settings in project files.

Supported sources

-   `.env`
-   `.env.*`
-   `appsettings.json`
-   `application.yml`
-   `application.properties`
-   `docker-compose.yml`
-   `.config`
-   Kubernetes manifests

Output example

``` json
{
 "dbType": "mssql",
 "host": "localhost",
 "port": 1433,
 "database": "ExampleDB"
}
```

------------------------------------------------------------------------

## CLI Manager

Responsible for detecting database CLI tools.

### Detection

Windows

    where sqlcmd

Linux / macOS

    which sqlcmd

### Response Example

``` json
{
 "installed": true,
 "version": "17.10",
 "path": "/usr/bin/sqlcmd"
}
```

------------------------------------------------------------------------

## Config Manager

Manages `.mcp/dbcli.config.json`.

Responsibilities

-   create configuration profiles
-   update profiles
-   set active profile
-   validate configuration

Example

``` json
{
 "version": 1,
 "activeProfile": "dev",
 "profiles": {
   "dev": {
     "dbType": "mssql",
     "cli": "sqlcmd",
     "connection": {
       "host": "localhost",
       "port": 1433,
       "database": "ExampleDb",
       "username": "app",
       "password": "${DB_PASSWORD}"
     },
     "limits": {
       "timeoutSeconds": 30,
       "maxRows": 500
     }
   }
 }
}
```

------------------------------------------------------------------------

# 7. Connection Modes

The system must support **three connection modes**.

  Mode                   Description
  ---------------------- -------------------------------------------
  Project Detection      auto detect connection from project files
  Config Profile         persistent connection stored in config
  Temporary Connection   runtime-only connection

------------------------------------------------------------------------

# 8. Temporary Connection Mode

Temporary connection allows users to execute queries **without creating
configuration files**.

This is useful when:

-   running quick diagnostics
-   CI/CD pipelines
-   environments without write permission
-   users do not want to persist credentials

------------------------------------------------------------------------

## Temporary Connection Workflow

### Step 1 --- Missing Configuration

If no configuration profile exists, the server must ask:

    No database configuration found.

    Create configuration profile?

    1 Yes – create config file
    2 No – temporary connection

------------------------------------------------------------------------

### Step 2 --- Choose Database Type

    Select database type

    1 SQL Server (sqlcmd)
    2 MySQL (mysql)
    3 MariaDB (mariadb)
    4 PostgreSQL (psql)
    5 Oracle (sqlplus)

CLI availability must be shown

Example

    SQL Server (sqlcmd) ✔ installed
    MySQL (mysql) ✘ not installed

------------------------------------------------------------------------

### Step 3 --- CLI Missing

If CLI is missing the system must show install instructions.

Example

Windows

    winget install Microsoft.SQLCMD

Linux

    sudo apt install mssql-tools

------------------------------------------------------------------------

### Step 4 --- Connection Input

User provides connection details

Required

-   host
-   database
-   dbType

Optional

-   port
-   username
-   password

------------------------------------------------------------------------

### Step 5 --- Create Temporary Connection Object

``` json
{
 "type": "temporary",
 "dbType": "mssql",
 "cli": "sqlcmd",
 "connection": {
   "host": "localhost",
   "database": "TestDB"
 }
}
```

------------------------------------------------------------------------

## Temporary Connection Restrictions

Temporary connections must:

-   exist only in memory
-   never write to disk
-   never save credentials

Temporary connections must be removed when server stops.

------------------------------------------------------------------------

# 9. SQL Security Policy

The MCP server must enforce **SELECT‑only execution**.

Allowed

-   SELECT
-   WITH ... SELECT
-   EXPLAIN SELECT

Forbidden

-   INSERT
-   UPDATE
-   DELETE
-   MERGE
-   CREATE
-   ALTER
-   DROP
-   EXEC
-   CALL
-   GRANT
-   REVOKE

Validation must follow **fail‑closed** principle.

If SQL parser fails, the query must be rejected.

------------------------------------------------------------------------

# 10. CLI Execution Examples

SQL Server

    sqlcmd -S localhost -Q "SELECT @@VERSION"

MySQL

    mysql -h localhost -e "SELECT VERSION()"

PostgreSQL

    psql -c "SELECT version();"

------------------------------------------------------------------------

# 11. MCP Tools

## doctor()

Returns system diagnostics

Example

``` json
{
 "serverVersion": "2.0",
 "cliStatus": [
   {"dbType":"mssql","installed":false}
 ],
 "issues": ["sqlcmd not installed"]
}
```

------------------------------------------------------------------------

## scanProjectDbConfigs()

Detects database configurations from project.

------------------------------------------------------------------------

## initConfig()

Creates persistent configuration profiles.

------------------------------------------------------------------------

## setActiveProfile()

Sets profile used for queries.

------------------------------------------------------------------------

## getInstallInstructions()

Returns installation steps for CLI tools.

------------------------------------------------------------------------

## createTemporaryConnection()

Creates runtime-only connection.

------------------------------------------------------------------------

## runSelectQuery()

Executes read‑only SQL query.

Input

``` json
{
 "sql": "SELECT * FROM users LIMIT 10"
}
```

------------------------------------------------------------------------

# 12. NPM Package Design

Example package name

    @mcp/dbcli-server

Install

    npm install -g @mcp/dbcli-server

Run

    npx @mcp/dbcli-server --stdio

------------------------------------------------------------------------

# 13. Repository Structure

    dbcli-mcp/
     ├ src
     │ ├ server
     │ ├ scanner
     │ ├ config
     │ ├ validator
     │ ├ cli
     │ ├ formatter
     │ └ tools
     ├ tests
     ├ docs
     ├ package.json
     └ README.md

------------------------------------------------------------------------

# 14. Testing Strategy

Unit Tests

-   SQL validator
-   CLI detection
-   configuration parsing

Integration Tests

-   CLI execution
-   database connectivity

Security Tests

-   forbidden SQL detection
-   SQL injection attempts

------------------------------------------------------------------------

# 15. Acceptance Criteria

  ID    Requirement
  ----- --------------------------------------------
  AC1   server starts without config
  AC2   server starts without CLI
  AC3   doctor() reports missing components
  AC4   SELECT queries execute successfully
  AC5   UPDATE queries rejected
  AC6   multi‑statement queries rejected
  AC7   temporary connection works
  AC8   temporary connection not persisted
  AC9   temporary connection removed after restart

------------------------------------------------------------------------

# 16. Security Considerations

Core security rules

1 SELECT‑only queries\
2 no credential exposure\
3 result size limits\
4 query timeouts\
5 no arbitrary shell execution

------------------------------------------------------------------------

# 17. Future Enhancements

Possible roadmap

-   encrypted credentials
-   OS credential manager integration
-   driver-based database execution
-   query caching
-   metrics and monitoring

------------------------------------------------------------------------

END OF REQUIREMENTS
