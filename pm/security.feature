# language: zh-TW
Feature: Security（安全性）
  作為 系統管理者
  我希望 MCP Server 嚴格執行安全規則
  以便 確保資料庫資料不被意外修改且認證資訊不被洩露

  Background:
    Given 伺服器已啟動

  Scenario: 系統不允許任意 shell 執行
    When 使用者嘗試透過查詢注入 shell 命令
    Then 系統應拒絕執行

  Scenario: 認證資訊不被暴露於回傳結果中
    Given 已建立包含密碼的資料庫連線
    When 使用者執行 doctor()
    Then 回傳結果中不應包含資料庫密碼

  Scenario: 暫時連線的認證資訊不被持久化
    Given 已建立包含 username 與 password 的暫時連線
    When 檢查檔案系統中的所有檔案
    Then 暫時連線的認證資訊不應出現在任何檔案中
