# language: zh-TW
Feature: Config Management（設定檔管理）
  作為 開發者或 AI Agent
  我希望 能建立與管理資料庫連線設定檔
  以便 持久化儲存常用的資料庫連線設定

  Scenario: 建立設定檔與 Profile
    Given 伺服器已啟動
    And 不存在 ".mcp/dbcli.config.json" 設定檔
    When 使用者執行 initConfig() 並提供 profile 名稱 "dev" 與連線設定
      | 欄位     | 值         |
      | dbType   | mssql      |
      | cli      | sqlcmd     |
      | host     | localhost  |
      | port     | 1433       |
      | database | ExampleDb  |
      | username | app        |
    Then 系統應建立 ".mcp/dbcli.config.json" 設定檔
    And 設定檔應包含 "dev" profile
    And activeProfile 應設定為 "dev"

  Scenario: 設定作用中 Profile
    Given 伺服器已啟動
    And 設定檔中存在 "dev" 與 "staging" 兩個 profile
    And 目前 activeProfile 為 "dev"
    When 使用者執行 setActiveProfile() 並指定 profile 為 "staging"
    Then activeProfile 應切換為 "staging"

  Scenario: Profile 包含 timeout 與 maxRows 限制
    Given 伺服器已啟動
    When 使用者執行 initConfig() 並提供 profile 包含 limits 設定
      | 欄位           | 值  |
      | timeoutSeconds | 30  |
      | maxRows        | 500 |
    Then 設定檔中的 profile 應包含 limits 設定
    And timeoutSeconds 應為 30
    And maxRows 應為 500
