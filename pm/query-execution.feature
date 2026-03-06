# language: zh-TW
Feature: Query Execution（查詢執行）
  作為 開發者或 AI Agent
  我希望 能透過 MCP Server 執行唯讀的 SQL 查詢
  以便 安全地查詢資料庫中的資料供開發與除錯使用

  Background:
    Given 伺服器已啟動
    And 已建立有效的資料庫連線

  Scenario: 成功執行 SELECT 查詢
    Given 連線的資料庫中存在 "users" 資料表
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "SELECT * FROM users LIMIT 10"
    Then 系統應成功執行查詢
    And 系統應回傳結構化的查詢結果

  Scenario: 成功執行 WITH ... SELECT 查詢
    Given 連線的資料庫中存在 "orders" 資料表
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "WITH cte AS (SELECT * FROM orders) SELECT * FROM cte"
    Then 系統應成功執行查詢
    And 系統應回傳結構化的查詢結果

  Scenario: 成功執行 EXPLAIN SELECT 查詢
    Given 連線的資料庫中存在 "users" 資料表
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "EXPLAIN SELECT * FROM users"
    Then 系統應成功執行查詢
    And 系統應回傳結構化的查詢結果

  Scenario Outline: 拒絕禁止的 SQL 操作
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "<禁止的SQL>"
    Then 系統應拒絕執行查詢
    And 系統應回傳查詢被拒絕的原因
    Examples:
      | 禁止的SQL                              |
      | INSERT INTO users VALUES (1, 'test')   |
      | UPDATE users SET name = 'test'         |
      | DELETE FROM users WHERE id = 1         |
      | MERGE INTO users USING source ON id=id |
      | CREATE TABLE test (id INT)             |
      | ALTER TABLE users ADD column1 INT      |
      | DROP TABLE users                       |
      | TRUNCATE TABLE users                   |
      | EXEC sp_help                           |
      | CALL procedure_name()                  |
      | GRANT SELECT ON users TO public        |
      | REVOKE SELECT ON users FROM public     |

  Scenario: 拒絕多語句查詢
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "SELECT 1; DROP TABLE users"
    Then 系統應拒絕執行查詢
    And 系統應回傳查詢被拒絕的原因

  Scenario: SQL 解析失敗時依 fail-closed 原則拒絕查詢
    When 使用者執行 runSelectQuery() 並提供無法解析的 SQL
    Then 系統應拒絕執行查詢
    And 系統應回傳查詢被拒絕的原因

  Scenario Outline: 透過不同資料庫 CLI 執行查詢
    Given 連線的資料庫類型為 "<db_type>"
    And "<cli_tool>" CLI 工具已安裝
    When 使用者執行 runSelectQuery() 並提供 SQL 為 "<查詢語句>"
    Then 系統應透過 "<cli_tool>" 執行查詢
    And 系統應回傳結構化的查詢結果
    Examples:
      | db_type    | cli_tool | 查詢語句                |
      | mssql      | sqlcmd   | SELECT @@VERSION        |
      | mysql      | mysql    | SELECT VERSION()        |
      | postgresql | psql     | SELECT version()        |

  Scenario: 查詢結果受 maxRows 限制
    Given 連線設定的 maxRows 為 500
    And 資料表中有超過 500 筆資料
    When 使用者執行 runSelectQuery() 查詢該資料表
    Then 回傳結果不應超過 500 筆

  Scenario: 查詢超時被中止
    Given 連線設定的 timeoutSeconds 為 30
    When 使用者執行 runSelectQuery() 並提供需要超過 30 秒的查詢
    Then 系統應在超時後中止查詢
