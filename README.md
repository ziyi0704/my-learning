# HRMS — 深色科技風企業人資管理系統

![Status](https://img.shields.io/badge/Status-Frontend_Completed_(Mock_API)-00F0FF?style=for-the-badge)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3_Dark-7952B3?style=for-the-badge&logo=bootstrap&logoColor=white)
![jQuery](https://img.shields.io/badge/jQuery-3.7_AJAX-0769AD?style=for-the-badge&logo=jquery&logoColor=white)
![Chart.js](https://img.shields.io/badge/Chart.js-4.x-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Roadmap](https://img.shields.io/badge/Next-Laravel_%7C_MySQL_%7C_Python-EF4444?style=for-the-badge)

---

## 1. 專案介紹

**CyberHR** 是一套採用**多頁面架構（MPA）**與**角色權限分流（RBAC）**設計的企業級人資管理系統。介面融合深邃太空黑背景、玻璃擬態（Glassmorphism）卡片與賽博青霓虹光暈視覺，並具備等寬字體數據排版與實體列印最佳化。

> **目前開發進度（v1.0 Frontend & Mock Engine）**：
> 本專案已完成完整前端架構、跨模組業務邏輯連動（打卡 ➔ 請假簽核 ➔ 薪資自動扣款試算）以及擬真非同步資料引擎。後端 **PHP (Laravel) + MySQL** 與 **Python 數據分析微服務** 已完成介面與欄位對齊設計，列於下一階段開發排程。

![CyberHR 系統首頁預覽](assets/screenshots/index.png)

### 系統畫面預覽 (Screenshots)

| 人資戰情儀表板 (`hr.html`) | 系統互動視窗與明細預覽 (`Modal`) |
| :---: | :---: |
| ![人資戰情儀表板](assets/screenshots/hr.png) | ![互動視窗預覽](assets/screenshots/modal.png) |
| 即時 KPI 指標、Chart.js 數據圖表與 AI 離職風險預警 | 玻璃擬態深色科技風 Modal 互動與明細檢視 |

### 核心亮點與架構特色

#### ① 前後端解耦與無痛銜接設計（Backend-Ready Architecture）
* **雙模式 API 切換器（`js/config.js`）**：透過 `USE_MOCK` 開關隔離視圖與資料來源。現階段由 `$.ajax()` 讀取初始 JSON 並寫入 `localStorage` 持久化操作狀態；未來串接 Laravel API 時，無需改寫任何畫面渲染邏輯。
* **對齊關聯式資料庫慣例**：所有模擬 JSON 資料欄位全面採用 `snake_case`（如 `emp_code`、`base_salary`、`approval_status`）與外鍵關聯設計，可直接對應未來 MySQL 資料表與 Laravel Eloquent Model。
* **統一非同步回應封裝（`apiClient.js`）**：預先配置 `Authorization: Bearer` 標頭注入與標準回應格式（`{ success, message, data, errors }`），對齊 Laravel Sanctum 驗證規範。

#### ② 跨模組自動化業務閉環
* **智慧出勤判定**：員工線上打卡自動擷取系統時間，超過 `09:00` 自動標記為遲到（`late`）。
* **薪資跨模組自動試算**：人資端點擊「同步假勤並自動試算」時，系統自動掃描當月已核准（`approved`）的假單——事假按日薪全扣、病假按半薪扣款並自動取消當月全勤獎金，即時重算應發總額與實發淨額。
* **加密憑證風格電子薪資單**：支援線上預覽雙欄明細，並透過專屬 `@media print` 樣式表，一鍵轉換為乾淨的白底黑字正式薪資單列印或匯出 PDF。

### 角色權限與功能模組 (RBAC)

系統依據登入帳號的 `system_role` 自動進行頁面分流與權限控管：

| 入口頁面 | 角色權限 | 核心功能模組 |
| :--- | :--- | :--- |
| **`index.html`** | **公開首頁** | 系統核心特色展示、Navbar 登入入口、Bootstrap Modal 登入驗證與一鍵帶入測試帳號 |
| **`admin.html`** | **系統管理員**<br>(`admin`) | • **系統總覽**：全公司帳號統計、權限角色分佈、系統操作稽核日誌<br>• **帳號與權限管理**：調整員工系統角色、重設密碼、啟用/停用帳號<br>• **系統維護中心**：一鍵重置全站 `localStorage` 模擬資料 |
| **`hr.html`** | **人資專員/主管**<br>(`hr`) | • **戰情儀表板**：即時 KPI 指標、Chart.js 部門人數與出勤趨勢圖、AI 離職風險預警介面（預留 Python 引擎）<br>• **員工檔案庫**：員工 CRUD 表單、多條件即時篩選、右側滑出式 Offcanvas 個人詳情<br>• **全公司出勤監控**：全員打卡狀態檢視、異常篩選、Excel 報表匯出介面<br>• **假勤簽核中心**：一鍵「核准 / 駁回」員工請假申請並連動薪資系統<br>• **薪資結算與發放**：自動扣薪試算、單筆微調加班費/獎金、勾選批次發薪（發放後鎖定編輯）、電子薪資單預覽與列印 |
| **`employee.html`** | **一般員工**<br>(`employee`) | • **個人工作台**：個人本月出勤天數、剩餘特休額度、最新薪資發放狀態<br>• **線上打卡與查詢**：支援辦公室 / 遠端上班與下班打卡、個人歷史出勤查詢<br>• **線上請假申請**：提交特休、病假、事假申請單並即時追蹤審核進度<br>• **我的電子薪資單**：僅限檢視本人歷史薪資明細與列印憑證 |

### 技術棧 (Tech Stack)

#### 目前已實作（Frontend & Simulation）
* **介面與版型**：HTML5、CSS3 Custom Properties、Bootstrap 5.3（`data-bs-theme="dark"`）、Font Awesome 6
* **互動與非同步**：JavaScript (ES5/ES6)、jQuery 3.7（事件委派、`$.ajax`、`$.when`、`$.Deferred`）
* **資料視覺化與字體**：Chart.js 4.x、Google Fonts（`Inter`、`Noto Sans TC`、`JetBrains Mono`）
* **模擬持久化層**：JSON Seed Data + Browser `localStorage`

#### 規劃擴充中（Backend & Data Science）
* **後端框架與認證**：PHP 8.2+ / Laravel 11+、Laravel Sanctum (Bearer Token)、RBAC Middleware
* **資料庫**：MySQL 8.0（關聯式資料表設計與 Eloquent ORM）
* **數據分析與報表微服務**：Python (Flask / FastAPI / pandas / scikit-learn) 負責員工離職風險預測模型與 `.xlsx` 財務出勤報表生成

### 專案目錄結構

```text
hr-tech-system/
├── .github/
│   └── copilot-instructions.md   # AI 協作開發與前後端對齊規範
├── assets/
│   └── screenshots/              # 系統介面截圖（index.png、hr.png、modal.png）
├── index.html                    # 未登入公開首頁（含登入 Modal）
├── admin.html                    # 系統管理員後台
├── hr.html                       # 人資管理中心
├── employee.html                 # 一般員工自助服務平台
├── css/
│   ├── variables.css             # 深色科技風色票與 Bootstrap 5 變數覆寫
│   ├── layout.css                # 公開首頁與登入後側邊欄/導覽列佈局
│   ├── components.css            # 玻璃擬態卡片、霓虹按鈕、表格與電子薪資單樣式
│   └── print.css                 # 電子薪資單 @media print 白底列印專用樣式
├── data/                         # 模擬 MySQL 資料表的初始 JSON（snake_case）
│   ├── employees.json            # 員工與登入帳號資料
│   ├── attendance.json           # 出勤打卡紀錄
│   ├── leaves.json               # 請假申請單
│   ├── payrolls.json             # 薪資結算明細
│   └── analytics.json            # 模擬 Python AI 離職風險分析數據
└── js/
    ├── config.js                 # 全局設定（USE_MOCK 開關與 API Base URL）
    ├── services/
    │   ├── apiClient.js          # 統一 AJAX 請求封裝與標頭管理
    │   ├── hrService.js          # 核心業務邏輯與跨模組計算引擎
    │   └── authService.js        # 登入驗證、Session 管理與頁面權限守衛
    ├── components/
    │   └── layout.js             # 共用側邊欄與頂部導覽列動態渲染器
    ├── views/
    │   ├── adminViews.js         # 管理員各子分頁視圖邏輯
    │   ├── hrViews.js            # 人資中心各子分頁視圖邏輯
    │   └── employeeViews.js      # 員工平台各子分頁視圖邏輯
    └── pages/
        ├── indexPage.js          # 首頁登入 Modal 與快速測試帳號綁定
        ├── adminPage.js          # admin.html 入口控制器
        ├── hrPage.js             # hr.html 入口控制器
        └── employeePage.js       # employee.html 入口控制器
```

### 本機執行與測試帳號

#### 啟動方式
由於系統透過 `$.ajax()` 非同步讀取本地 `data/*.json` 初始化資料庫，請勿直接雙擊開啟 HTML 檔案，建議透過本地 HTTP 伺服器執行：

1. 使用 **VS Code** 開啟本專案資料夾。
2. 安裝並啟用 **Live Server** 擴充套件。
3. 右鍵點擊 `index.html` 選擇 **`Open with Live Server`**（預設開啟 `http://127.0.0.1:5500`）。

#### 內建測試帳號（登入 Modal 支援一鍵帶入）

| 系統角色 | 測試工號 (`emp_code`) | 預設密碼 (`password`) | 進入頁面 |
| :--- | :--- | :--- | :--- |
| **系統管理員 (Admin)** | `ADM-001` | `123456` | `admin.html` |
| **人資主管 (HR)** | `HR-001` | `123456` | `hr.html` |
| **一般員工 (Employee)** | `EMP-001` | `123456` | `employee.html` |

> **提示**：你可開啟兩個瀏覽器視窗分別登入 `EMP-001` 與 `HR-001`，實測「員工線上送出請假單 ➔ 人資即時核准 ➔ 薪資模組自動扣款重算」的完整跨模組連動；若需還原初始狀態，可登入管理員帳號點擊「重置全站模擬資料」。

### 開發路線圖 (Roadmap)

- [x] **Phase 1：深色科技風 UI 設計系統與多頁面權限骨架**（Bootstrap 5 + Font Awesome + 共用 Layout 元件）
- [x] **Phase 2：jQuery AJAX 模擬資料引擎與持久化層**（`localStorage` CRUD 與 `USE_MOCK` 切換架構）
- [x] **Phase 3：三大角色業務閉環與電子薪資單列印**（出勤判定、請假簽核、薪資跨模組自動試算）
- [ ] **Phase 4：PHP (Laravel) + MySQL 後端 API 建置**（Migration、Eloquent Model、Sanctum Token 驗證與 RESTful API 串接）
- [ ] **Phase 5：Python 數據分析與自動化報表微服務**（Flask / FastAPI 串接 MySQL 實作員工離職風險預測模型與 Excel 報表匯出）

---

## 2. 學習歷程自評

> 評分標準：1 ~ 5 分（1 分為基礎概念，5 分為熟練應用）

| 技術項目 | 自評分數 (1~5) | 相關框架 / 技術細節 |
| :--- | :---: | :--- |
| **HTML** | 4 | — |
| **CSS** | 4 | Bootstrap |
| **JavaScript** | 3 | jQuery, AJAX, Vue.js |
| **PHP** | 2 | Laravel |
| **MySQL / SQLite** | 5 | — |
| **Python** | 5 | OOP, Flask API |
