# language: zh-TW
Feature: CLI Management（CLI 工具管理）
  作為 開發者或 AI Agent
  我希望 系統能偵測資料庫 CLI 工具的安裝狀態並提供安裝指引
  以便 快速確認環境是否就緒並解決缺失的相依工具

  Scenario Outline: 偵測已安裝的 CLI 工具
    Given 伺服器已啟動
    And 系統中已安裝 "<cli_tool>" CLI 工具
    When 系統偵測 "<db_type>" 的 CLI 工具
    Then 系統應回傳 installed 為 true
    And 回傳結果應包含版本資訊與路徑
    Examples:
      | db_type    | cli_tool |
      | mssql      | sqlcmd   |
      | mysql      | mysql    |
      | mariadb    | mariadb  |
      | postgresql | psql     |
      | oracle     | sqlplus  |

  Scenario Outline: 偵測未安裝的 CLI 工具
    Given 伺服器已啟動
    And 系統中未安裝 "<cli_tool>" CLI 工具
    When 系統偵測 "<db_type>" 的 CLI 工具
    Then 系統應回傳 installed 為 false
    Examples:
      | db_type    | cli_tool |
      | mssql      | sqlcmd   |
      | mysql      | mysql    |
      | mariadb    | mariadb  |
      | postgresql | psql     |
      | oracle     | sqlplus  |

  Scenario: 取得 CLI 工具的 Windows 安裝指引
    Given 伺服器已啟動
    And 系統中未安裝 "sqlcmd" CLI 工具
    And 作業系統為 Windows
    When 使用者執行 getInstallInstructions() 並指定 dbType 為 "mssql"
    Then 系統應回傳安裝指引，包含 "winget install Microsoft.SQLCMD"

  Scenario: 取得 CLI 工具的 Linux 安裝指引
    Given 伺服器已啟動
    And 系統中未安裝 "sqlcmd" CLI 工具
    And 作業系統為 Linux
    When 使用者執行 getInstallInstructions() 並指定 dbType 為 "mssql"
    Then 系統應回傳安裝指引，包含 "sudo apt install mssql-tools"
