# language: zh-TW
Feature: Project Scanner（專案資料庫設定掃描）
  作為 開發者或 AI Agent
  我希望 系統能自動偵測專案中的資料庫連線設定
  以便 不需手動輸入連線資訊即可查詢資料庫

  Scenario Outline: 從專案設定檔偵測資料庫設定
    Given 伺服器已啟動
    And 專案目錄中存在 "<設定檔>" 且包含資料庫連線資訊
    When 使用者執行 scanProjectDbConfigs()
    Then 系統應回傳偵測到的資料庫設定，包含 dbType、host、port、database
    Examples:
      | 設定檔                  |
      | .env                    |
      | appsettings.json        |
      | application.yml         |
      | application.properties  |
      | docker-compose.yml      |

  Scenario: 專案中無任何資料庫設定檔
    Given 伺服器已啟動
    And 專案目錄中不存在任何支援的資料庫設定檔
    When 使用者執行 scanProjectDbConfigs()
    Then 系統應回傳未找到任何資料庫設定
