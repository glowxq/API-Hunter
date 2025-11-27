# 日志排查链接配置指南

## 功能说明

该功能允许在问题上报时自动生成日志排查链接，方便快速定位和排查问题。系统会根据请求的 URL 自动匹配对应的日志服务，并将 traceId 填充到日志查询链接中。

## 配置方式

### 1. 在配置文件中添加日志配置

在配置文件的 `issueReportConfig` 中添加 `logConfigs` 数组：

```json
{
  "issueReportConfig": {
    "enabled": true,
    "reportUrl": "https://your-feishu-form-url",
    "logConfigs": [
      {
        "name": "配置名称",
        "requestUrls": [
          "https://api.example.com",
          "https://service.example.com"
        ],
        "logService": "https://logs.example.com/search?query=${traceId}"
      }
    ]
  }
}
```

### 2. 配置字段说明

- **name**: 配置的名称，用于标识该配置（如：`hk-prod`、`hk-test`）
- **requestUrls**: 请求 URL 列表，支持多个。系统会使用 `startsWith` 匹配请求 URL
- **logService**: 日志服务链接模板，使用 `${traceId}` 作为占位符

### 3. 占位符说明

在 `logService` 中使用 `${traceId}` 作为占位符，系统会自动将其替换为实际的 traceId。

**示例：**
```
模板: https://logs.example.com/search?query=${traceId}
实际: https://logs.example.com/search?query=abc123def456
```

## 配置示例

### 示例 1：Grafana 日志服务

```json
{
  "name": "hk-prod-grafana",
  "requestUrls": [
    "https://service-g.example.com",
    "https://service-admin-g.example.cn"
  ],
  "logService": "https://devops-grafana-cn.example.com/d/bdpzp3w3jkt8ga/logs-explorer-namespace?orgId=1&from=now-30m&to=now&timezone=browser&var-DS_LOGS=P927F6C9C0E9E772A&var-namespace=service&var-query=${traceId}&var-Filters="
}
```

### 示例 2：阿里云 SLS 日志服务

```json
{
  "name": "hk-prod-aliyun",
  "requestUrls": [
    "https://service.example.com",
    "https://service-c.example.com"
  ],
  "logService": "https://sls.console.aliyun.com/lognext/project/k8s-log-xxx/logsearch/apps-o-log?slsRegion=cn-hongkong"
}
```

### 示例 3：多环境配置

```json
{
  "issueReportConfig": {
    "enabled": true,
    "reportUrl": "https://arashivision.feishu.cn/share/base/form/xxx",
    "logConfigs": [
      {
        "name": "生产环境",
        "requestUrls": [
          "https://api.example.com",
          "https://service.example.com"
        ],
        "logService": "https://logs.example.com/prod?query=${traceId}"
      },
      {
        "name": "测试环境",
        "requestUrls": [
          "https://api-test.example.com",
          "https://service-test.example.com"
        ],
        "logService": "https://logs.example.com/test?query=${traceId}"
      }
    ]
  }
}
```

## 工作流程

1. 用户点击"问题上报"按钮
2. 系统提取请求的 traceId（优先从响应头 `X-Trace-Id`，其次从响应体 `requestId`）
3. 系统根据请求 URL 匹配对应的日志配置
4. 系统将 `${traceId}` 替换为实际的 traceId
5. 生成的日志排查链接作为 `prefill_日志排查链接` 参数传递给飞书表单

## 动态导入和更新配置

### 方法 1：通过插件界面导入

1. 点击插件的"导入配置"按钮
2. 选择包含 `logConfigs` 的配置文件
3. 系统会自动合并和更新配置

### 方法 2：直接编辑 defaul_config.json

1. 找到项目根目录的 `defaul_config.json` 文件
2. 在 `issueReportConfig` 中添加或修改 `logConfigs`
3. 重新构建插件

### 方法 3：通过代码动态更新

在插件代码中，可以通过以下方式动态更新配置：

```javascript
// 获取当前配置
const currentConfig = await chrome.storage.local.get('config')

// 更新 logConfigs
currentConfig.config.issueReportConfig.logConfigs = [
  {
    name: "新配置",
    requestUrls: ["https://new-api.example.com"],
    logService: "https://new-logs.example.com?query=${traceId}"
  }
]

// 保存配置
await chrome.storage.local.set({ config: currentConfig.config })
```

## 注意事项

1. **URL 匹配规则**：使用 `startsWith` 进行匹配，确保配置的 URL 是请求 URL 的前缀
2. **traceId 获取优先级**：
   - 首先从响应头获取（默认字段：`X-Trace-Id`）
   - 如果没有，则从响应体获取（默认字段：`requestId`）
   - 可以在 `quickCopyConfig` 中配置字段名
3. **配置优先级**：如果一个请求 URL 匹配多个配置，将使用第一个匹配的配置
4. **空配置处理**：如果 `logConfigs` 为空或未配置，日志排查链接将显示"未找到匹配的日志服务"

## 迁移指南

如果你之前使用 `handler.js` 管理日志配置，可以按以下步骤迁移：

### 原 handler.js 代码：
```javascript
const logConfigs = [
  {
    name: "hk-prod-2",
    requestUrls: ['https://service-g.example.com'],
    logServcie: 'https://logs.example.com?query=${}'
  }
]
```

### 迁移到配置文件：
```json
{
  "issueReportConfig": {
    "logConfigs": [
      {
        "name": "hk-prod-2",
        "requestUrls": ["https://service-g.example.com"],
        "logService": "https://logs.example.com?query=${traceId}"
      }
    ]
  }
}
```

**注意**：
- 字段名从 `logServcie` 改为 `logService`
- 占位符从 `${}` 改为 `${traceId}`（更清晰和语义化）

## 故障排查

### 问题：日志链接未生成

**可能原因：**
1. 请求 URL 未匹配到任何配置
2. traceId 为空
3. `logConfigs` 配置为空

**解决方法：**
1. 检查配置文件中的 `requestUrls` 是否正确
2. 检查响应头和响应体中是否包含 traceId
3. 打开浏览器控制台，查看是否有相关错误信息

### 问题：日志链接不正确

**可能原因：**
1. 占位符未正确替换
2. URL 编码问题

**解决方法：**
1. 确保使用 `${traceId}` 作为占位符
2. traceId 会自动进行 URL 编码

## 参考资源

- [配置文件示例](../default_config.json)
- [类型定义](../src/types/index.ts)

