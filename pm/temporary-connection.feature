# language: zh-TW
Feature: Temporary Connection（暫時連線）
  作為 開發者或 AI Agent
  我希望 能建立不寫入磁碟的暫時資料庫連線
  以便 在不需要持久化設定的情境下快速執行查詢

  Background:
    Given 伺服器已啟動

  Scenario: 無設定檔時系統詢問是否建立設定檔或使用暫時連線
    Given 不存在任何資料庫設定
    When 使用者嘗試執行查詢
    Then 系統應詢問使用者選擇建立設定檔或使用暫時連線

  Scenario: 選擇暫時連線後顯示資料庫類型與 CLI 可用性
    Given 使用者選擇使用暫時連線
    When 系統顯示資料庫類型清單
    Then 清單應包含 SQL Server、MySQL、MariaDB、PostgreSQL、Oracle
    And 每個資料庫類型應顯示對應 CLI 工具的安裝狀態

  Scenario: 選擇的資料庫 CLI 未安裝時顯示安裝指引
    Given 使用者選擇暫時連線的資料庫類型為 "SQL Server"
    And "sqlcmd" CLI 工具未安裝
    When 系統偵測到 CLI 未安裝
    Then 系統應顯示對應的安裝指引

  Scenario: 使用必填欄位建立暫時連線
    Given 使用者選擇暫時連線的資料庫類型為 "mssql"
    And "sqlcmd" CLI 工具已安裝
    When 使用者執行 createTemporaryConnection() 並提供連線資訊
      | 欄位     | 值        |
      | host     | localhost |
      | database | TestDB    |
      | dbType   | mssql     |
    Then 系統應建立暫時連線物件
    And 暫時連線的 type 應為 "temporary"
    And 暫時連線的 cli 應為 "sqlcmd"

  Scenario: 使用完整欄位建立暫時連線
    Given 使用者選擇暫時連線的資料庫類型為 "mssql"
    And "sqlcmd" CLI 工具已安裝
    When 使用者執行 createTemporaryConnection() 並提供連線資訊
      | 欄位     | 值        |
      | host     | localhost |
      | port     | 1433      |
      | database | TestDB    |
      | dbType   | mssql     |
      | username | sa        |
      | password | pass123   |
    Then 系統應建立暫時連線物件
    And 暫時連線應僅存在於記憶體中

  Scenario: 暫時連線不寫入磁碟
    Given 已建立一個暫時連線
    When 檢查檔案系統
    Then ".mcp/dbcli.config.json" 不應包含暫時連線的資訊
    And 暫時連線的認證資訊不應被儲存至任何檔案

  Scenario: 伺服器重啟後暫時連線被移除
    Given 已建立一個暫時連線
    When 伺服器停止並重新啟動
    Then 先前建立的暫時連線應不存在
