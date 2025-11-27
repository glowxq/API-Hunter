# 日志排查链接功能更新说明

## 更新时间
2025-10-27

## 功能概述
在问题上报功能中新增"日志排查链接"字段，支持根据请求 URL 和 traceId 自动生成对应的日志服务查询链接。

## 主要变更

### 1. 类型定义更新
**文件**: `src/types/index.ts`

新增类型定义：
- `LogConfig`: 日志配置接口
  - `name`: 配置名称
  - `requestUrls`: 匹配的请求 URL 列表
  - `logService`: 日志服务链接模板

更新类型定义：
- `IssueReportConfig`: 添加 `logConfigs?: LogConfig[]` 可选字段

### 2. 默认配置更新
**文件**: `defaul_config.json`

在 `issueReportConfig` 中添加 `logConfigs` 配置，包含 4 个环境配置：
- hk-prod-2 (Grafana)
- hk-prod (阿里云 SLS)
- hk-test-1 (Grafana)
- hk-test-2 (Grafana)

### 3. 核心功能实现
**文件**: `src/popup/App.vue`

#### 新增函数
```typescript
generateLogCheckUrl(requestUrl: string, traceId: string): string
```
- 根据请求 URL 匹配对应的日志配置
- 将 `${traceId}` 替换为实际的 traceId
- 返回完整的日志查询链接

#### 更新函数
```typescript
reportIssue(request: NetworkRequest)
```
- 调用 `generateLogCheckUrl` 生成日志排查链接
- 将日志链接作为 `prefill_日志排查链接` 参数传递给飞书表单

#### 配置兼容性处理
- 在默认配置中添加 `logConfigs: []`
- 在配置导入时确保 `logConfigs` 字段存在
- 向后兼容不包含 `logConfigs` 的旧配置文件

### 4. 示例配置更新
**文件**: `example_config.json`

添加 `logConfigs` 示例配置，展示如何配置日志服务链接。

### 5. 文档
**新增文件**: `docs/log-config-guide.md`

详细的使用指南，包括：
- 功能说明
- 配置方式
- 配置示例
- 工作流程
- 动态导入和更新方法
- 故障排查
- 迁移指南

## 使用方式

### 配置日志服务
在配置文件的 `issueReportConfig.logConfigs` 中添加配置：

```json
{
  "issueReportConfig": {
    "enabled": true,
    "reportUrl": "https://your-feishu-form-url",
    "logConfigs": [
      {
        "name": "生产环境",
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

### 问题上报流程
1. 用户点击"问题上报"按钮
2. 系统自动提取 traceId
3. 根据请求 URL 匹配日志配置
4. 生成日志排查链接
5. 在飞书表单中自动填充以下字段：
   - `prefill_traceId`: 追踪 ID
   - `prefill_调试信息`: 详细的调试信息
   - `prefill_日志排查链接`: 日志服务查询链接 ⭐️ **新增**

## 技术细节

### URL 匹配
使用 `requestUrl.startsWith(configUrl)` 进行匹配，确保精确匹配 URL 前缀。

### traceId 获取优先级
1. 响应头（默认：`X-Trace-Id`）
2. 响应体（默认：`requestId`）
3. 可通过 `quickCopyConfig` 配置字段名

### 占位符替换
- 使用 `${traceId}` 作为占位符（更清晰和语义化）
- 自动进行 URL 编码

### 配置管理
- 支持通过界面导入/导出配置
- 支持在配置文件中直接编辑
- 向后兼容旧版本配置

## 迁移说明

如果之前使用 `handler.js` 管理日志配置，请参考以下对比：

| 项目 | handler.js | 新配置方式 |
|------|------------|-----------|
| 配置位置 | 独立的 JS 文件 | 配置文件 `issueReportConfig.logConfigs` |
| 字段名 | `logServcie` (拼写错误) | `logService` |
| 占位符 | `${}` | `${traceId}` |
| 管理方式 | 手动编辑代码 | 通过配置文件或界面管理 |

## 测试建议

1. **配置验证**
   - 导入包含 `logConfigs` 的配置文件
   - 验证配置是否正确加载

2. **URL 匹配测试**
   - 测试不同环境的请求 URL 是否匹配正确的配置
   - 测试未匹配情况的处理

3. **日志链接生成**
   - 验证 `${traceId}` 是否正确替换
   - 验证 URL 编码是否正确

4. **问题上报**
   - 点击"问题上报"按钮
   - 检查飞书表单中的"日志排查链接"字段是否正确填充

## 兼容性

- ✅ 向后兼容不包含 `logConfigs` 的旧配置文件
- ✅ 如果 `logConfigs` 为空或未匹配，显示友好提示
- ✅ 不影响现有的问题上报功能

## 相关文件

- `src/types/index.ts` - 类型定义
- `src/popup/App.vue` - 核心实现
- `defaul_config.json` - 默认配置
- `example_config.json` - 示例配置
- `docs/log-config-guide.md` - 详细使用指南
- `handler.js` - 原参考实现（可保留作为参考）

