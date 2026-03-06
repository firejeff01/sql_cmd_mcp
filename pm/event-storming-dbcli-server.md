# 事件風暴分析：DB Script Runner MCP Server

## Bounded Context 1：Server Lifecycle（伺服器生命週期）

### Domain Events（領域事件）
- 🟠 伺服器已啟動：MCP Server 成功啟動，即使缺少設定檔或 CLI 工具也能啟動
- 🟠 伺服器已停止：MCP Server 停止運作，所有暫時連線被清除
- 🟠 系統診斷已完成：doctor() 回傳系統狀態，包含 CLI 安裝狀態與問題清單

### Commands（命令）
- 🔵 啟動伺服器：啟動 MCP Server，由系統或使用者觸發
- 🔵 停止伺服器：停止 MCP Server，由系統或使用者觸發
- 🔵 執行系統診斷 (doctor)：檢查所有 CLI 工具安裝狀態與系統健康狀況，由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 MCP Server Core：負責 MCP tool routing、lifecycle management、logging、error handling
  - 接收命令：啟動伺服器、停止伺服器、執行系統診斷
  - 產生事件：伺服器已啟動、伺服器已停止、系統診斷已完成

### Policies（政策/規則）
- 🔴 當 伺服器已停止 發生時 → 清除所有暫時連線（Temporary Connection）

---

## Bounded Context 2：Project Scanner（專案掃描）

### Domain Events（領域事件）
- 🟠 專案資料庫設定已偵測：從專案檔案中偵測到資料庫連線設定（dbType, host, port, database）
- 🟠 專案資料庫設定未找到：掃描專案檔案後未發現任何資料庫設定

### Commands（命令）
- 🔵 掃描專案資料庫設定 (scanProjectDbConfigs)：掃描專案中的設定檔以偵測資料庫設定，由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 Project Scanner：負責掃描專案檔案中的資料庫設定
  - 支援來源：`.env`、`.env.*`、`appsettings.json`、`application.yml`、`application.properties`、`docker-compose.yml`、`.config`、Kubernetes manifests
  - 接收命令：掃描專案資料庫設定
  - 產生事件：專案資料庫設定已偵測、專案資料庫設定未找到

### Policies（政策/規則）
- （無自動觸發政策）

---

## Bounded Context 3：CLI Management（CLI 工具管理）

### Domain Events（領域事件）
- 🟠 CLI 工具已偵測：偵測到指定資料庫的 CLI 工具已安裝，包含版本與路徑
- 🟠 CLI 工具未安裝：偵測到指定資料庫的 CLI 工具未安裝
- 🟠 安裝指引已提供：提供缺失 CLI 工具的安裝步驟（依作業系統區分）

### Commands（命令）
- 🔵 偵測 CLI 工具：檢查指定資料庫 CLI 工具是否安裝（Windows 使用 `where`、Linux/macOS 使用 `which`），由系統觸發
- 🔵 取得安裝指引 (getInstallInstructions)：取得缺失 CLI 工具的安裝步驟，由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 CLI Manager：負責偵測資料庫 CLI 工具的安裝狀態與提供安裝指引
  - 支援 CLI：sqlcmd (SQL Server)、mysql (MySQL)、mariadb (MariaDB)、psql (PostgreSQL)、sqlplus/sqlcl (Oracle)
  - 接收命令：偵測 CLI 工具、取得安裝指引
  - 產生事件：CLI 工具已偵測、CLI 工具未安裝、安裝指引已提供

### Policies（政策/規則）
- （無自動觸發政策）

---

## Bounded Context 4：Config Management（設定檔管理）

### Domain Events（領域事件）
- 🟠 設定檔已建立：成功建立 `.mcp/dbcli.config.json` 設定檔與 profile
- 🟠 設定檔已更新：Profile 設定已更新
- 🟠 作用中 Profile 已切換：Active profile 已變更為指定的 profile

### Commands（命令）
- 🔵 建立設定檔 (initConfig)：建立持久化的設定檔與 profile，由使用者/AI Agent 觸發
- 🔵 更新 Profile：更新既有 profile 的連線設定，由使用者/AI Agent 觸發
- 🔵 設定作用中 Profile (setActiveProfile)：設定查詢使用的 profile，由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 Config Manager：負責管理 `.mcp/dbcli.config.json`，包含 profile 的 CRUD 與驗證
  - 管理內容：version、activeProfile、profiles（含 dbType、cli、connection、limits）
  - 接收命令：建立設定檔、更新 Profile、設定作用中 Profile
  - 產生事件：設定檔已建立、設定檔已更新、作用中 Profile 已切換

### Policies（政策/規則）
- （無自動觸發政策）

---

## Bounded Context 5：Connection Management（連線管理）

### Domain Events（領域事件）
- 🟠 暫時連線已建立：成功建立 runtime-only 的暫時連線物件（僅存在記憶體中）
- 🟠 暫時連線已移除：暫時連線已從記憶體中移除
- 🟠 連線模式已決定：系統決定使用的連線模式（Project Detection / Config Profile / Temporary Connection）

### Commands（命令）
- 🔵 建立暫時連線 (createTemporaryConnection)：建立 runtime-only 連線（需提供 host、database、dbType，可選 port、username、password），由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 Temporary Connection：負責管理暫時連線物件的生命週期
  - 限制：僅存在記憶體中、不寫入磁碟、不儲存認證資訊、伺服器停止時移除
  - 接收命令：建立暫時連線
  - 產生事件：暫時連線已建立、暫時連線已移除

### Policies（政策/規則）
- 🔴 當 伺服器已停止 發生時 → 移除所有暫時連線

---

## Bounded Context 6：Query Execution（查詢執行）

### Domain Events（領域事件）
- 🟠 查詢已通過驗證：SQL 查詢通過安全驗證，確認為允許的 SELECT 類查詢
- 🟠 查詢已被拒絕：SQL 查詢包含禁止的操作（INSERT、UPDATE、DELETE、MERGE、CREATE、ALTER、DROP、EXEC、CALL、GRANT、REVOKE）或多語句查詢，或 SQL 解析失敗
- 🟠 查詢已執行成功：透過 CLI 工具執行 SELECT 查詢並取得結果
- 🟠 查詢結果已格式化：查詢結果已轉換為結構化格式供 AI Agent 使用

### Commands（命令）
- 🔵 執行 SELECT 查詢 (runSelectQuery)：提交 SQL 查詢進行驗證與執行，由使用者/AI Agent 觸發

### Aggregates（聚合）
- 🟡 SQL Validator：負責驗證 SQL 查詢的安全性
  - 允許：SELECT、WITH ... SELECT、EXPLAIN SELECT
  - 禁止：INSERT、UPDATE、DELETE、MERGE、CREATE、ALTER、DROP、EXEC、CALL、GRANT、REVOKE
  - 原則：fail-closed（解析失敗即拒絕）
  - 接收命令：驗證 SQL 查詢
  - 產生事件：查詢已通過驗證、查詢已被拒絕

- 🟡 CLI Executor：負責透過 CLI 工具執行已驗證的查詢
  - 限制：timeoutSeconds、maxRows
  - 安全規則：不允許任意 shell 執行
  - 接收命令：執行 SELECT 查詢
  - 產生事件：查詢已執行成功

- 🟡 Result Formatter：負責將 CLI 輸出格式化為結構化結果
  - 接收命令：格式化查詢結果
  - 產生事件：查詢結果已格式化

### Policies（政策/規則）
- 🔴 當 查詢已通過驗證 發生時 → 透過 CLI Executor 執行查詢
- 🔴 當 查詢已被拒絕 發生時 → 回傳拒絕原因，不執行查詢
- 🔴 當 SQL 解析失敗 發生時 → 依 fail-closed 原則拒絕查詢
