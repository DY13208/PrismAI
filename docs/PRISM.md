# 棱镜 AI

工作台入口为 http://127.0.0.1:13000/#prism ，Core 直达地址为 http://127.0.0.1:13001/main/prism 。Core 路由要求登录，并检查页面权限 `prism`。管理数据的接口只对 Core 系统管理员（`root` 角色）开放，其他角色即使能打开页面也读不到数据。

进入棱镜 AI 后，工作台顶栏和 Core 导航会自动隐藏。点击左下角头像，选择「返回工作台」退出。通过 Core 直达地址进入时，这个操作返回 Core 首页。返回不会注销账号。

## 数据存放位置

| 内容 | 位置 |
| --- | --- |
| 客户、产品、授权、调用记录、审计 | PostgreSQL 的 `core` 库，`prism` 模式，建表脚本为 `scripts/prism.sql` |
| ZIP 原包 | MinIO 存储桶 `prism-packages`，以 SHA-256 命名 |
| 解包后的源码归档 | Gitea 账号 `prism-bot` 下的私有仓库 |

授权密钥只保存摘要，完整密钥仅在创建时显示一次，丢失后需重新生成。检查只校验 ZIP 结构、入口和指纹，不执行包内代码。

## 自动识别

新增产品时先选来源，读取后显示识别结果，需要时点「修改」展开完整表单。识别按固定规则进行，不调用 AI 模型，也不执行代码：

- 技能：`SKILL.md` 的名称、说明和版本，脚本环境按文件类型判断。
- 专家：`AGENT.md`、`expert.json` 等，缺少的说明从 `README.md` 补充。
- MCP：`server.json`、`package.json`、`pyproject.toml`、`README.md` 和源码，识别名称、说明和传输协议。

没有读到的版本号和环境使用默认值，并标注「默认」。规则在 `ai-console` 的 `inspect.mjs` 和 `project-meta.mjs`，`node build.mjs --core` 会同时更新页面和服务端。

绑定现有 Gitea 仓库时，可以粘贴仓库或文件夹页面的地址。请先将私有仓库的读取权限授予 `prism-bot`。

仅显示名称、默认统计天数等个人偏好仍保存在浏览器。通过独立的 `preview.html` 打开时使用演示数据，与正式数据无关。

## 客户端接口

地址前缀为 `http://127.0.0.1:13001/main/api/prism/`，均为 POST，请求头带 `Authorization: Bearer pk_…`。`product` 填产品标识的完整值，例如 `skill.my-skill`，在产品详情的「基本信息」中查看。

| 接口 | 请求体 | 作用 |
| --- | --- | --- |
| `verify` | `{product}` | 校验授权，返回发布版本、指纹和到期时间 |
| `package` | `{product}` | 下载当前发布版本的 ZIP |
| `report` | `{product, ok, ms, task}` | 上报一次调用，`ms` 为整数毫秒 |

密钥暂停、过期、未关联产品，或产品未发布时返回 403。

## 更新和验证

1. 修改 `ai-console` 的 React 源码，执行 `node build.mjs --core`。它会生成独立的 `preview.html` 和 Core 使用的 `client/pages/prism/console.txt`，请勿手动修改生成文件。
2. 用 `scripts/build-core.sh` 在 Linux 容器内构建，再用 `apps/core-app/Dockerfile` 制作镜像，更新 `compose.yml` 中的标签后重建 `core`。
3. `scripts/prism-smoke.mjs` 在临时模式中测试接口，不影响正式数据。
4. `ai-console/check-core.mjs` 检查登录、全屏和返回，加 `--portal` 则经工作台进入。只读。
5. `ai-console/test-live.mjs` 和 `test-live-repo.mjs` 在真实页面走完整流程，仅在模块没有数据时运行，之后用 `scripts/prism-accept-clean.mjs` 清理。已有正式数据后不要使用。
