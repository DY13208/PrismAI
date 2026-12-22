# Core 外部数据库

用 Core 超级管理员打开 [系统设置 → 数据库](http://127.0.0.1:13001/main/settings/database-explorer)，点右上角「添加数据源」。输入唯一连接名、数据库类型、Core 容器可达的 IPv4、端口、库名、只读账号和密码。PostgreSQL 另填 Schema，默认为 public。点击「测试连接」，搜索并勾选表，再点「保存选表」。从左上连接下拉框切换，每个连接可以单独「管理选表」或「移除连接」。修改密码或地址需要移除后重新添加。

- 支持 PostgreSQL（5432）、MySQL（3306）、SQL Server（1433）。已用临时 PostgreSQL 16 和 MySQL 8.4 实库验证，SQL Server 和生产 TLS 证书未实测。
- 默认启用数据库 TLS，请使用信任链有效且包含目标 IP 的证书。测试库使用隔离网络、关闭 TLS。浏览器侧请用本机回环地址或 HTTPS。使用只读账户并在目标库限制可访问的表，测试连接会列出该账号可见的表。仅允许授权的数据库地址出站。
- 复用 Core 的 Database Explorer、数据库驱动及 secrets 服务。新增接口位于 server/routes/external-sources.ts，页面位于 client/pages/settings/database-explorer。数据库浏览器展示元数据。Core 内置页面设计器可对已选表进行只读样本查询，详见 DESIGNER.md。未接入全局工作流或 AI 工具。
- 单实例运行。连接配置在 Core 存储卷 /app/storage/.external-sources/connections.enc 中加密保存。备份需包含隐藏目录，并单独安全保管原 Core 加密密钥。移除连接只删除本地配置。
- 代码在 apps/core-app，部署镜像为 nocobase-platform-core:3.0.0-beta.9-designer。如需回退，将 compose.yml 的 core 镜像改回 nocobase-platform-core:before-datasources-70260653 并运行 docker compose up -d --no-build --no-deps core。回退后新入口不可见，保留存储卷。
