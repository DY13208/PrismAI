---
name: prism-dev
description: 按棱镜 AI 平台的规范开发、检查和提交技能、AI 专家（WorkBuddy 专家包）和 MCP 服务。用户要新建或修改技能、专家、MCP，整理棱镜开发仓库，升级版本号，或推送前检查平台能否识别时使用。
metadata:
  version: "1.4.0"
---

# 棱镜开发规范

开发仓库推送到 Gitea 后，棱镜 AI 会自动读取其中的技能、专家和 MCP，存为草稿，由管理员检查后发布。你的任务是让仓库内容能被正确识别。

## 仓库目录

```
skills/<英文名>/SKILL.md                         一个文件夹一个技能
experts/<英文名>/.codebuddy-plugin/plugin.json   一个文件夹一个 WorkBuddy 专家
mcp/<英文名>/                                    一个文件夹一个 MCP 服务
```

- 只识别这三个目录的直接子文件夹。以 `_` 或 `.` 开头的文件夹会被忽略，可用来放草稿。
- 专家包里 `skills/` 下的技能属于该专家，不会单独成为产品。
- 不是从平台模板创建、且只放一个产品的仓库，也可以把文件直接放在根目录。

## 工作步骤

1. 确认要做的是技能、专家还是 MCP。新建时复制本技能 `templates/` 下对应的文件夹，改成英文小写加连字符的名字，再替换其中所有示例内容。技能模板里的 `SKILL.template.md` 复制后改名为 `SKILL.md`。
2. 编写内容。专家先读 [references/expert.md](references/expert.md)，MCP 先读 [references/mcp.md](references/mcp.md)。
3. 改过的产品都要升高版本号，见下表。
4. 在仓库根目录运行 `node <本技能目录>/scripts/check.mjs`，有「✗」就修正后重跑。需要 Node.js 20 或更高版本。
5. 检查通过后，经用户同意再提交和推送。平台约一分钟内读取。

## 版本号

平台靠版本号区分新旧。内容改了但版本号没有升高时，平台不会更新，只会提示。

| 类型 | 写在哪里 |
| --- | --- |
| 技能 | `SKILL.md` 开头的 `metadata.version` |
| 专家 | `.codebuddy-plugin/plugin.json` 的 `version` |
| MCP | `package.json` 或 `pyproject.toml` 的 `version`；有 `server.json` 时以它为准 |

修正问题升末位（1.0.0 → 1.0.1），增加功能升中间位（1.0.1 → 1.1.0），用法不兼容升首位（1.1.0 → 2.0.0）。

## 名称不要随意改

文件夹路径和 `name` 用来对应平台里的产品。已经同步过的产品改文件夹名，会被当成新产品；技能改 `name` 会被拒绝。

平台列表和详情优先显示 `displayName.zh`，没有这个字段时才显示 `name`。`name`、文件夹名、专家的 `plugin` 和 `agentName`、MCP 的包名都保持英文，不要改成中文。

- 技能写在 `SKILL.md` 开头：`displayName: { zh: "中文名", en: "English Name" }`
- 专家写在 `.codebuddy-plugin/plugin.json` 的 `displayName`
- MCP 写在 `server.json` 的 `displayName`。平台按 `server.json`、`mcp.json`、`package.json`、`pyproject.toml` 的顺序读取

旧产品可以暂时不写 `displayName`。只改显示名也算内容更新，必须升高版本号。

## 文件与安装包

- 产品允许包含任意普通文件，包括 `.exe`、`.dll`、`.msi`、`.bat`、`.cmd`、ZIP/RAR/7z 等内嵌压缩包，以及安装所需的完整资源和配置文件。不要仅因文件扩展名删除文件、改成源码版或要求用户重新编译；按原样保留用户需要交付的安装包。
- 平台不因可执行文件、内嵌压缩包或疑似敏感配置的文件名拒绝同步，只提示人工核对；内嵌压缩包不会被自动解压或执行。
- 实际密码、令牌、私钥和授权 key 请通过环境变量等安全方式配置，避免意外泄露给客户。配置模板、示例环境变量文件可以正常提交。
- `node_modules`、`.venv` 等可重建的依赖文件夹建议写进 `.gitignore`；确需随安装包交付的文件应原样保留。
- 不支持符号链接、加密外层 ZIP 或异常文件路径。
- 每个产品最多 500 个文件，解压后不超过 64 MB。整个仓库压缩后不超过 20 MB。

## 关于授权

key 发给客户，由管理员在棱镜 AI 后台生成并关联产品。客户通过「棱镜 MCP」使用产品，平台在每次使用时检查 key。产品里不写 key，也不要自行编写授权校验代码。用户问到如何申请或使用 key 时，先读 [references/license.md](references/license.md)。
