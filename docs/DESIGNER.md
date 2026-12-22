# 可拖拽业务页

入口为 Core 的 /main/designer，或工作台「数据与页面」。原有 Grist 容器和存储不变。只有 Core 超级管理员可保存、预览和读取外部数据。配置文件位于 Core 存储卷 /app/storage/.visual-pages/pages.json。备份时包括隐藏目录。页面内不可存放凭据。单实例写入，有版本冲突保护。

1. 系统设置 → 数据库 → 添加数据源，使用专用只读账号并选表。选表允许超级管理员读取这些表的业务记录。如需隐藏敏感列，请通过数据库视图和授权限制访问。更换同名连接会使页面按名称重新绑定。
2. 页面设计 → 新建页面。拖入数据表格，点区块后选表，字段名按物理列名填写并用半角逗号分隔。空字段取前 12 列，每次最多 50 行，未指定排序。指标只统计取得的样本。只读，无业务写回。
3. 使用 AI 导入 / 导出复制配置，交给 Coding Agent 修改，粘贴返回值，应用后拖动区块并保存。无需云端设计器。已有 TSX 页面需要转换为下面的区块。不会自动发送数据库内容给 AI。

## 给 Coding Agent 的提示

生成可由本项目 Puck 0.24.3 导入的 JSON，仅输出含 content 数组的对象。保留已有区块 id，每个新 id 在整页唯一且只用英文字母、数字、下划线、短横线。只使用用户授权的「连接名/表名」，未知时 binding 为空。不要生成 SQL、脚本、密码或 API Key。最多 80 个区块。Heading 的 size 使用 large 或 small，Table 的 limit 使用数字 10、25、50，Metric 的 operation 使用 count、sum、avg。示例如下。

~~~json
{"content":[
 {"type":"Heading","props":{"id":"h1","size":"large","text":"库存概览"}},
 {"type":"Columns","props":{"id":"c1","left":[{"type":"Metric","props":{"id":"m1","title":"库存样本","binding":"","field":"qty","operation":"sum"}}],"right":[{"type":"Note","props":{"id":"n1","text":"请在属性面板选择库存表。"}}]}},
 {"type":"Table","props":{"id":"t1","title":"库存明细","binding":"","columns":"","limit":10}}
]}
~~~

## 部署与回退

镜像 nocobase-platform-core:3.0.0-beta.9-designer。如需回退，在 compose.yml 将 core 镜像恢复为 nocobase-platform-core:3.0.0-beta.9-datasources，执行 docker compose up -d --no-build --no-deps core，工作台 apps.json 的 data 改回 grist 并移除 route。
