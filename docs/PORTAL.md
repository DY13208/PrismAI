# 工作台接入与数据管理

打开 http://127.0.0.1:13000/ 。配置文件为 gateway/portal/apps.json，保存后刷新工作台即可加载。首次进入某个板块时才加载应用，切换板块保留已加载的页面。整个工作台刷新后会重新载入当前入口。目录为公开静态文件，禁止写入密码、令牌、含密钥的链接或敏感信息。

## 选择接入方式

| 目标 | 操作 | 身份与数据 |
| --- | --- | --- |
| 在 NocoBase 3 中构建 | 由 Core 应用或官方插件注册客户端页面、服务端接口与权限，发布后在 apps 添加 source 为 core、route 为页面相对路径的条目 | 由同一 Core 管理登录和数据权限 |
| 在 NocoBase 无代码版中搭建 | 仅在已有独立无代码实例时填写 sources.nocobaseLowCode.base，例如该实例的 HTTPS 根地址。在实例内建表和设计页面，复制页面相对路径及必要的菜单标识到 route | 独立实例管理登录、角色及数据库。尚未安装或连接该实例 |
| 使用 Grist 搭建表格、表单、图表 | 本机选择在线表格，用已开通的 Core 账号登录。导入 Excel 或 CSV，在文档里添加页面和组件。用 source 为 grist、route 为文档相对路径添加快捷入口 | 每名成员有独立身份，文档另行授权。导入内容不自动进入 Core |
| 嵌入已有 ERP、WMS 或 MES | 将对应条目设为 url，去掉 source 与 route，填入可信 HTTPS 地址，启用前检查系统自身允许嵌入 | 系统保留原登录和授权，未配置单点登录或数据同步 |

例如已上线的知识库在目录中使用以下配置。业务模块同样可以只写相对路由，无需独立服务器。

```json
{"id":"knowledge","title":"知识库","source":"core","route":"knowledge"}
```

同一业务名称可选任一来源。ERP、WMS、MES 仅为示例，修改前要先确认页面已发布，最后再将 enabled 改为 true。新增条目使用唯一小写英文编号。上游系统须允许工作台作为 frame-ancestors，检查浏览器第三方 Cookie 策略。不得绕过上游的防嵌入策略。应用导航不授予数据权限。外部应用使用受限 iframe，不支持自动弹窗。接入局域网或公网前须配置 HTTPS 和各系统的身份服务。

## 版本与维护

- 保留 NocoBase 3 Core 和 Studio。版本差异见 https://docs.nocobase.com/zh-CN/faq/from-v2/ 。
- 运行 scripts/backup.ps1 或 scripts/backup.sh 会短暂停止 Grist 做一致性备份。还原脚本会覆盖原有核心数据库与文件，务必先做备份。Grist 会恢复到新卷，原卷保留，.env 的 GRIST_VOLUME 记录新卷名。目录配置、网关配置及密码没有自动覆盖，请在恢复时核对备份里的 portal、gateway.Caddyfile、grist.Caddyfile 和 env.txt。
- scripts/check-grist.py 使用 requests 和 openpyxl，新建并删除两个测试文档来验证 CSV、XLSX 导入。仅对本机执行。

顶部仅显示应用级入口。已有原生菜单的页面可设置 `"parent":"biz"`，保留原有深链接并高亮业务入口。例如 #knowledge 和 #projects。

## 统一账号管理

超级管理员在「棱镜 AI → 管理 → 账号管理」开通人员或编辑角色。任意启用的 Core 个人账号自动开通统一登录，无须手动登记；同步失败可重新同步。支持搜索、同步、停用和启用。授权密钥与员工账号分开管理。

- 工作台、业务应用与棱镜使用 Core 身份。棱镜区分超级管理员（Core root）、管理员（可有多人）和普通成员。普通成员可查看除账号管理、系统设置外的所有棱镜业务页面，不可修改业务数据或下载私有归档；源码仓库权限独立授予。管理员可维护棱镜业务、查看账号和系统设置；账号角色及启停、网关证书、管理 MCP 凭据仍由超级管理员管理。棱镜角色不会授予 Core、Studio、Grist 或 Gitea 系统管理员权限。
- 代码仓库使用 Core 用户名或邮箱及密码。每个平台账号默认建立对应的 Gitea 账号。启动时、每分钟以及打开账号管理时都会核对，发现缺失就立即创建。若提示账号已保存但未同步，请在原记录中重试。
- 从工作台域名进入时，Core 也走同一主机名下的 `/core`，已登录的 Core 会话会带进开发环境。普通成员第一次访问时自动创建独立的 Studio 账号，系统按 Core ID 绑定。`core` 子域名仍可单独打开 Core。在线表格入口仅在本机提供，首次访问加入 Grist 工作区，默认没有文档权限。成员的内部邮箱是 p 加去掉连字符的 Core ID 加 @portal.invalid，可用来授予文档权限。
- 系统设置的主账号需同时满足 root、已验证邮箱和 CORE_ADMIN_EMAIL 匹配，才能沿用原 Studio 管理员与表格设计账号。部署前核对现有数据库管理员邮箱和 .env 里的 CORE_ADMIN_EMAIL、STUDIO_ADMIN_EMAIL、STUDIO_PASSWORD。更改初始变量不会更改已建账号。
- 统一登录不复制 Core 密码。Studio 桥接凭据在 portal-identities 卷中，备份文件 portal-identities.tgz 必须保密，与 Studio 和 Core 数据一起还原。首次升级需更新 login 和 gateway。未接入系统不共享会话。
- 从 http://127.0.0.1:13000/ 进入。表格入口可通过同一台机器的本地端口 13003 使用。

- 绑定票据为 8 小时的 HttpOnly 严格同站 Cookie。业务会话失效时受保护的新请求会被拒绝。请使用顶部退出登录，关闭页面前先保存改动。当前浏览器以外的其他设备、独立登录的 CLI/API、已有长连接不保证同时注销。独立服务的原生登录仍保留。
- 只在受信任开发机使用，避免同一主机名上运行不可信服务，端口无法隔离 Cookie。局域网单点登录须另行部署 HTTPS、独立域名和正式企业身份服务。不要将管理密码、.env 或备份提交到 Git。
- 登录桥接源码位于 gateway/login.mjs。重新部署需同步 compose.yml、gateway、config/grist 及私有环境变量。测试命令为 python check-login.py 和 python scripts/check-grist.py。
