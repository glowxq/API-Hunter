<div align="center">
  <img src="https://res.glowxq.com/logo/logo.svg" alt="接口猎手" width="120" height="120">
  
  # 🎯 接口猎手 API Hunter
  
  > 专业的API调试与追踪工具 - 让接口问题无处遁形
  
  ![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-green)
  ![Vue 3](https://img.shields.io/badge/Vue-3.x-brightgreen)
  ![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)
  ![License](https://img.shields.io/badge/License-MIT-yellow)
  ![Version](https://img.shields.io/badge/Version-3.1.0-orange)
</div>

## ✨ 核心特性

- 🎯 **智能监听** - 自动捕获匹配的API请求，实时记录请求响应数据
- 🔍 **问题定位** - 智能识别异常接口，快速筛选错误请求
- 💾 **持久化存储** - 请求记录不会因页面刷新而丢失，随时回溯查看
- 🛠️ **调试工具** - 一键生成CURL命令，支持请求重试和调试信息复制
- 🔄 **URL替换** - 配置规则将线上接口重定向到本地环境
- 📊 **统计分析** - 实时统计请求数量、错误率、响应时间

## 📸 功能截图

| 主界面 | 请求详情 | 配置管理 |
|--------|----------|----------|
| ![主界面](./screenshots/main-interface.png) | ![请求详情](./screenshots/request-detail.png) | ![配置管理](./screenshots/config-management.png) |

## 🚀 快速开始

### 安装

**Chrome应用商店（推荐）**
```
打开 Chrome Web Store 搜索"接口猎手"或直接访问：
https://chromewebstore.google.com/detail/ioellebholblbemjaknpjfnchngkbcjh
```

**本地安装**
```bash
# 克隆项目
git clone https://github.com/your-username/API-Hunter.git

# 安装依赖
npm install

# 构建
npm run build

# 加载到Chrome
# 1. 打开 chrome://extensions/
# 2. 开启"开发者模式"
# 3. 点击"加载已解压的扩展程序"，选择 dist 目录
```

### 基本使用

1. **配置监听规则**
   ```json
   {
     "apiPrefixes": ["https://api.example.com", "*/api/*"],
     "includeSuccessRequests": true,
     "maxRecords": 1000
   }
   ```

2. **开始监听** - 点击"开始监听"按钮，插件自动记录匹配的请求

3. **查看详情** - 点击任意请求查看完整的请求响应信息

4. **导出调试信息** - 一键复制格式化的调试信息，便于问题报告

## 💡 解决的痛点

### 🔧 偶发问题难以复现
传统的开发者工具在页面刷新后会清空请求记录，导致偶发问题无法回溯。本插件持久化存储请求记录，随时可以查看历史请求。

### 🔍 异常接口难以识别
在大量请求中手动查找异常接口效率低下。本插件自动识别并标记问题请求，支持按状态筛选。

### 🚀 Bug复现流程繁琐
配置URL替换规则，将线上接口自动重定向到本地环境，一键重试请求，快速复现问题。

### 💬 沟通成本高
提供一键复制完整调试信息功能，包含请求响应、错误堆栈、环境信息，降低团队沟通成本。

## 📋 配置说明

详细配置项请参考 [example_config.json](./example_config.json)

主要配置项：
- `apiPrefixes` - API前缀匹配规则（支持通配符）
- `domainConfig` - 域名白名单配置
- `urlReplaceRules` - URL替换规则
- `responseValidationRules` - 响应验证规则
- `maxRecords` - 最大记录数量
- `quickCopyConfig` - 快速复制配置

## 🔧 开发

### 技术栈
- **框架**: Vue 3 + TypeScript
- **UI库**: Element Plus
- **构建**: Vite
- **规范**: Manifest V3

### 本地开发
```bash
npm install          # 安装依赖
npm run dev          # 开发模式（监听文件变化）
npm run build        # 生产构建
npm run type-check   # 类型检查
```

### 项目结构
```
src/
├── background/      # 后台脚本（Service Worker）
├── content-script/  # 内容脚本（注入页面）
├── page-script/     # 页面脚本（拦截请求）
├── popup/           # 弹窗界面
├── types/           # TypeScript类型定义
└── utils/           # 工具函数
```

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📞 联系方式

- 微信：glowxq
- 邮箱：glowxq@qq.com

---

⭐ 如果这个项目对你有帮助，请给个 Star 支持一下！
