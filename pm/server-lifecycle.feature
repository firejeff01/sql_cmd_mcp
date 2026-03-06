# language: zh-TW
Feature: Server Lifecycle（伺服器生命週期）
  作為 開發者或 AI Agent
  我希望 MCP Server 能可靠地啟動與停止
  以便 即使在缺少設定檔或 CLI 工具的環境中也能使用服務

  Scenario: 伺服器在無設定檔的情況下成功啟動
    Given 系統中不存在 ".mcp/dbcli.config.json" 設定檔
    When 使用者啟動 MCP Server
    Then 伺服器應成功啟動
    And 伺服器應可接受 MCP 協定請求

  Scenario: 伺服器在無 CLI 工具的情況下成功啟動
    Given 系統中未安裝任何資料庫 CLI 工具
    When 使用者啟動 MCP Server
    Then 伺服器應成功啟動
    And 伺服器應可接受 MCP 協定請求

  Scenario: 伺服器停止時清除所有暫時連線
    Given 伺服器已啟動
    And 存在一個暫時連線
    When 伺服器停止運作
    Then 所有暫時連線應從記憶體中移除

  Scenario: 執行系統診斷回報缺失元件
    Given 伺服器已啟動
    And 系統中未安裝 "sqlcmd" CLI 工具
    When 使用者執行 doctor()
    Then 系統應回傳診斷結果，包含伺服器版本
    And 診斷結果的 cliStatus 應顯示 "mssql" 的 installed 為 false
    And 診斷結果的 issues 應包含 "sqlcmd not installed"

  Scenario: 執行系統診斷回報所有元件正常
    Given 伺服器已啟動
    And 系統中已安裝所有支援的 CLI 工具
    When 使用者執行 doctor()
    Then 系統應回傳診斷結果，包含伺服器版本
    And 診斷結果的 issues 應為空陣列
