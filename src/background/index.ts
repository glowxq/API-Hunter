/**
 * Chrome插件后台服务 - Service Worker
 * 负责监听网络请求和管理数据存储
 */

// 内联类型定义
interface NetworkRequest {
  id: string
  url: string
  method: string
  status: number
  statusText: string
  requestHeaders: Record<string, string>
  responseHeaders: Record<string, string>
  requestBody?: string
  responseBody?: string
  timestamp: number
  duration: number
  domain: string
  isError: boolean
  isValidationError?: boolean
  errorType?: string
}

interface ResponseValidationRule {
  key: string
  expectedValue: string
  operator: 'equals' | 'not_equals' | 'contains' | 'not_contains'
  enabled: boolean
}

interface UrlReplaceRule {
  from: string
  to: string
  enabled: boolean
}

interface DomainBlacklistConfig {
  enabled: boolean
  domains: string[]
}

interface PageBlacklistConfig {
  enabled: boolean
  pages: string[]
}

interface MonitorConfig {
  apiPrefixes: string[]
  isActive: boolean
  includeSuccessRequests: boolean
  onlyRecordFetchXHR: boolean
  maxRecords: number
  autoExport: boolean
  enableConsoleLog: boolean
  urlReplaceRules: UrlReplaceRule[]
  responseValidationRules: ResponseValidationRule[]
  domainConfig: DomainConfig
  domainBlacklist: DomainBlacklistConfig
  pageBlacklist: PageBlacklistConfig
}

interface DomainConfig {
  enabled: boolean
  domains: string[]
}

interface StorageData {
  config: MonitorConfig
  requests: NetworkRequest[]
  lastUpdated: number
}

interface Message {
  type: string
  payload?: any
}

interface MessageResponse {
  success: boolean
  data?: any
  error?: string
}

// 内联工具函数
function generateId(): string {
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36)
}

function isErrorStatus(status: number): boolean {
  return status >= 400
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'unknown'
  }
}

function matchesAnyApiPrefix(url: string, prefixes: string[]): boolean {
  if (!prefixes || prefixes.length === 0) {
    logIfEnabled('🔍 没有配置API前缀')
    return false
  }

  logIfEnabled('🔍 检查URL匹配:', url)
  logIfEnabled('🔍 配置的前缀:', prefixes)

  const result = prefixes.some(prefix => {
    const matches = matchesApiPrefix(url, prefix)
    logIfEnabled(`🔍 ${url} vs ${prefix} = ${matches}`)
    return matches
  })

  logIfEnabled('🔍 最终匹配结果:', result)
  return result
}

/**
 * 检查URL是否匹配指定API前缀（支持通配符）
 */
function matchesApiPrefix(url: string, apiPrefix: string): boolean {
  if (!apiPrefix || !url) return false

  // 如果是通配符格式
  if (apiPrefix.includes('*')) {
    return matchesWildcardApiPrefix(url, apiPrefix)
  }

  // 传统的前缀匹配
  return url.startsWith(apiPrefix)
}

/**
 * 通配符域名段匹配（支持 * 和 ? 通配符）
 * 例如：store* 匹配 store-cdn, store123 等
 */
function matchesDomainSegment(pattern: string, segment: string): boolean {
  // * 匹配任意字符
  if (pattern === '*') return true
  
  // 没有通配符，精确匹配
  if (!pattern.includes('*') && !pattern.includes('?')) {
    return pattern === segment
  }
  
  // 将通配符模式转换为正则表达式
  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')  // 转义特殊字符
    .replace(/\*/g, '.*')  // * 匹配任意字符
    .replace(/\?/g, '.')   // ? 匹配单个字符
  
  const regex = new RegExp(`^${regexPattern}$`)
  return regex.test(segment)
}

/**
 * 通配符API前缀匹配（增强版，支持多段通配符）
 * 支持格式：
 * - *.example.com （原有格式）
 * - store*.example.* （多段通配符）
 * - api-*.example.* （多个通配符段）
 */
function matchesWildcardApiPrefix(url: string, wildcardPrefix: string): boolean {
  try {
    logIfEnabled(`🔍 通配符匹配: ${url} vs ${wildcardPrefix}`)

    // 解析URL
    const urlObj = new URL(url)
    logIfEnabled(`🔍 解析URL: 域名=${urlObj.hostname}, 路径=${urlObj.pathname}`)

    // 处理通配符前缀
    let prefixPattern = wildcardPrefix
    let protocolRequired = ''

    // 检查是否指定了协议
    if (prefixPattern.startsWith('http://') || prefixPattern.startsWith('https://')) {
      const protocolMatch = prefixPattern.match(/^(https?:\/\/)/)
      if (protocolMatch) {
        protocolRequired = protocolMatch[1]
        prefixPattern = prefixPattern.substring(protocolMatch[1].length)
        logIfEnabled(`🔍 检测到协议要求: ${protocolRequired}`)
      }
    }

    // 如果指定了协议，检查协议是否匹配
    if (protocolRequired && !url.startsWith(protocolRequired)) {
      logIfEnabled(`🔍 协议不匹配: 要求${protocolRequired}, 实际${urlObj.protocol}//`)
      return false
    }

    // 分离域名和路径部分
    const parts = prefixPattern.split('/')
    const domainPattern = parts[0]
    const pathPattern = parts.length > 1 ? '/' + parts.slice(1).join('/') : ''
    logIfEnabled(`🔍 域名模式: ${domainPattern}, 路径模式: ${pathPattern}`)

    // 如果域名模式包含通配符，使用增强的多段匹配
    if (domainPattern.includes('*')) {
      const urlDomain = urlObj.hostname
      
      // 特殊处理传统的 *.example.com 格式（向后兼容）
      if (domainPattern.startsWith('*.') && !domainPattern.substring(2).includes('*')) {
        const baseDomain = domainPattern.substring(2)
        const domainMatches = urlDomain === baseDomain || urlDomain.endsWith('.' + baseDomain)
        logIfEnabled(`🔍 传统通配符格式匹配: ${urlDomain} vs ${baseDomain} = ${domainMatches}`)
        
        if (!domainMatches) {
          return false
        }
      } else {
        // 新的多段通配符匹配逻辑
        // 将域名模式和URL域名按点号分割
        const patternSegments = domainPattern.split('.')
        const urlSegments = urlDomain.split('.')
        
        logIfEnabled(`🔍 域名段匹配: 模式段=${JSON.stringify(patternSegments)}, URL段=${JSON.stringify(urlSegments)}`)
        
        // 段数必须相同（除非使用单独的 * 作为段）
        if (patternSegments.length !== urlSegments.length) {
          // 检查是否所有多余的段都能被 * 匹配
          if (patternSegments.length > urlSegments.length) {
            logIfEnabled(`🔍 域名段数不匹配: 模式${patternSegments.length}段, URL${urlSegments.length}段`)
            return false
          }
          
          // 如果URL段数更多，检查模式最后一段是否为 *
          const lastPattern = patternSegments[patternSegments.length - 1]
          if (lastPattern !== '*') {
            logIfEnabled(`🔍 域名段数不匹配且最后一段不是通配符: ${lastPattern}`)
            return false
          }
        }
        
        // 逐段匹配
        for (let i = 0; i < patternSegments.length; i++) {
          const patternSeg = patternSegments[i]
          const urlSeg = urlSegments[i]
          
          if (!matchesDomainSegment(patternSeg, urlSeg)) {
            logIfEnabled(`🔍 域名段不匹配: ${patternSeg} vs ${urlSeg}`)
            return false
          }
          
          logIfEnabled(`🔍 域名段匹配成功: ${patternSeg} vs ${urlSeg}`)
        }
        
        logIfEnabled(`🔍 多段通配符域名匹配成功`)
      }

      // 如果有路径要求，检查路径是否匹配
      if (pathPattern) {
        const urlPath = urlObj.pathname + urlObj.search
        
        // 如果路径模式也包含通配符，使用模糊匹配
        if (pathPattern.includes('*')) {
          const pathRegex = pathPattern
            .replace(/[.+^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*')
          const regex = new RegExp(`^${pathRegex}`)
          const pathMatches = regex.test(urlPath)
          logIfEnabled(`🔍 路径通配符匹配: ${urlPath} vs ${pathPattern} = ${pathMatches}`)
          return pathMatches
        } else {
          const pathMatches = urlPath.startsWith(pathPattern)
          logIfEnabled(`🔍 路径前缀匹配: ${urlPath} vs ${pathPattern} = ${pathMatches}`)
          return pathMatches
        }
      }

      logIfEnabled(`🔍 通配符匹配成功`)
      return true
    }

    return false
  } catch (error) {
    logIfEnabled('🔍 通配符API前缀匹配失败:', error)
    return false
  }
}

/**
 * 检查当前域名是否匹配配置的域名列表（支持多段通配符）
 */
function matchesDomainConfig(currentDomain: string, configuredDomains: string[]): boolean {
  if (!currentDomain || !configuredDomains || configuredDomains.length === 0) {
    return false
  }

  // 清理当前域名，移除协议和端口
  const cleanCurrentDomain = currentDomain.replace(/^https?:\/\//, '').split(':')[0]

  return configuredDomains.some(configDomain => {
    // 清理配置的域名
    const cleanConfigDomain = configDomain.replace(/^https?:\/\//, '').split(':')[0]

    // 如果域名模式包含通配符，使用增强的多段匹配
    if (cleanConfigDomain.includes('*')) {
      return matchesWildcardDomain(cleanCurrentDomain, cleanConfigDomain)
    }

    // 精确匹配
    return cleanCurrentDomain === cleanConfigDomain
  })
}

/**
 * 通配符域名匹配（支持多段通配符）
 * 支持格式：
 * - *.example.com （传统格式）
 * - store*.example.* （多段通配符）
 * - api-*.example.* （多个通配符段）
 */
function matchesWildcardDomain(domain: string, domainPattern: string): boolean {
  // 特殊处理传统的 *.example.com 格式（向后兼容）
  if (domainPattern.startsWith('*.') && !domainPattern.substring(2).includes('*')) {
    const baseDomain = domainPattern.substring(2)
    return domain === baseDomain || domain.endsWith('.' + baseDomain)
  }

  // 新的多段通配符匹配逻辑
  // 将域名模式和URL域名按点号分割
  const patternSegments = domainPattern.split('.')
  const domainSegments = domain.split('.')

  // 段数必须相同
  if (patternSegments.length !== domainSegments.length) {
    return false
  }

  // 逐段匹配
  for (let i = 0; i < patternSegments.length; i++) {
    const patternSegment = patternSegments[i]
    const domainSegment = domainSegments[i]

    // 如果模式段是 *，匹配任意内容
    if (patternSegment === '*') {
      continue
    }

    // 如果模式段包含 *，使用通配符匹配
    if (patternSegment.includes('*')) {
      const regex = patternSegment
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')  // 转义特殊字符
        .replace(/\*/g, '.*')  // * 转换为 .*
      const segmentRegex = new RegExp(`^${regex}$`)
      if (!segmentRegex.test(domainSegment)) {
        return false
      }
    } else {
      // 精确匹配
      if (patternSegment !== domainSegment) {
        return false
      }
    }
  }

  return true
}

/**
 * 检查URL是否在域名黑名单中
 */
function isInDomainBlacklist(url: string, blacklistConfig: DomainBlacklistConfig): boolean {
  if (!blacklistConfig || !blacklistConfig.enabled) {
    return false
  }

  try {
    const urlObj = new URL(url)
    return matchesDomainConfig(urlObj.hostname, blacklistConfig.domains)
  } catch {
    return false
  }
}

/**
 * 检查URL是否在页面黑名单中
 */
function isInPageBlacklist(url: string, blacklistConfig: PageBlacklistConfig): boolean {
  if (!blacklistConfig || !blacklistConfig.enabled) {
    return false
  }

  try {
    return blacklistConfig.pages.some(pattern => {
      return matchesPagePattern(url, pattern)
    })
  } catch {
    return false
  }
}

/**
 * 页面URL模式匹配（支持通配符）
 */
function matchesPagePattern(url: string, pattern: string): boolean {
  if (!pattern || !url) return false

  try {
    // 转义正则表达式特殊字符，但保留 * 作为通配符
    const escapedPattern = pattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
    
    const regex = new RegExp(`^${escapedPattern}$`)
    return regex.test(url)
  } catch (error) {
    logIfEnabled('页面URL模式匹配失败:', error)
    return false
  }
}

/**
 * 检查是否应该在当前标签页注入content script
 */
function shouldInjectContentScript(url: string, domainConfig: DomainConfig, domainBlacklist?: DomainBlacklistConfig, pageBlacklist?: PageBlacklistConfig): boolean {
  if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('moz-extension://')) {
    return false // 不在浏览器内部页面注入
  }

  // 优先检查黑名单（黑名单优先级最高）
  if (domainBlacklist && isInDomainBlacklist(url, domainBlacklist)) {
    logIfEnabled('⛔ URL在域名黑名单中，不注入:', url)
    return false
  }

  if (pageBlacklist && isInPageBlacklist(url, pageBlacklist)) {
    logIfEnabled('⛔ URL在页面黑名单中，不注入:', url)
    return false
  }

  // 如果未启用域名限制，默认不注入（更安全的做法）
  if (!domainConfig.enabled) {
    return false
  }

  try {
    const urlObj = new URL(url)
    return matchesDomainConfig(urlObj.hostname, domainConfig.domains)
  } catch {
    return false
  }
}

/**
 * 根据URL替换规则替换URL（支持通配符）
 * 支持格式：
 * - 精确匹配：https://api.example.com/v1
 * - 通配符路径匹配（使用星号）：匹配任何域名下的指定路径
 * - 通配符域名匹配（使用星号）：匹配指定协议下任何域名的指定路径
 */
function applyUrlReplaceRules(url: string, rules: UrlReplaceRule[]): string {
  if (!url || !rules || rules.length === 0) return url

  for (const rule of rules) {
    if (!rule.enabled) continue

    // 检查规则是否包含通配符
    if (rule.from.includes('*')) {
      // 将通配符模式转换为正则表达式
      const regexPattern = rule.from
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')  // 转义特殊字符
        .replace(/\*/g, '.*')  // * 匹配任意字符
      
      const regex = new RegExp(`^${regexPattern}`)
      
      if (regex.test(url)) {
        // 提取匹配的部分并替换
        const match = url.match(regex)
        if (match) {
          // 如果 to 中包含 $1, $2 等，替换捕获组
          let replacedUrl = rule.to
          
          // 简单替换：将匹配到的通配符部分保留
          // 例如：url = https://api.example.com/store-service/test
          //      from = */store-service
          //      to = http://localhost:8080/store-service
          const fromParts = rule.from.split('*')
          const urlAfterWildcard = url.substring(match[0].length - fromParts[fromParts.length - 1].length)
          
          // 如果 to 中也有通配符，保留匹配的部分
          if (rule.to.includes('*')) {
            const toParts = rule.to.split('*')
            replacedUrl = toParts[0] + urlAfterWildcard
          } else {
            // 否则直接使用 to + 剩余路径
            replacedUrl = rule.to + urlAfterWildcard
          }
          
          logIfEnabled(`🔄 URL替换(通配符): ${url} → ${replacedUrl}`)
          return replacedUrl
        }
      }
    } else {
      // 精确前缀匹配
      if (url.startsWith(rule.from)) {
        const replacedUrl = url.replace(rule.from, rule.to)
        logIfEnabled(`🔄 URL替换: ${url} → ${replacedUrl}`)
        return replacedUrl
      }
    }
  }

  return url
}

/**
 * 更新declarativeNetRequest规则以实现URL代理
 */
async function updateNetRequestRules(rules: UrlReplaceRule[]): Promise<void> {
  try {
    // 清除现有规则
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules()
    const ruleIdsToRemove = existingRules.map(rule => rule.id)

    if (ruleIdsToRemove.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ruleIdsToRemove
      })
    }

    // 添加新的重定向规则
    const enabledRules = rules.filter(rule => rule.enabled)
    const newRules = enabledRules.map((rule, index) => ({
      id: index + 1,
      priority: 1,
      action: {
        type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
        redirect: {
          regexSubstitution: rule.to + '\\1'
        }
      },
      condition: {
        regexFilter: `^${escapeRegex(rule.from)}(.*)$`,
        resourceTypes: ['xmlhttprequest'] as chrome.declarativeNetRequest.ResourceType[]
      }
    }))

    if (newRules.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        addRules: newRules
      })
      logIfEnabled(`🔄 已更新 ${newRules.length} 条URL重定向规则`)
    }
  } catch (error) {
    console.error('更新URL重定向规则失败:', error)
  }
}

/**
 * 转义正则表达式特殊字符
 */
function escapeRegex(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 执行单个验证规则的验证逻辑
 * @param actualValue 实际值（字符串）
 * @param expectedValue 期望值（字符串）
 * @param operator 操作符
 * @returns 验证结果对象
 */
function performValidation(actualValue: string, expectedValue: string, operator: string): {
  isValid: boolean
  reason: string
} {
  switch (operator) {
    case 'equals':
      // 只有当值等于期望值时才正常，否则标记为异常
      if (actualValue !== expectedValue) {
        return {
          isValid: false,
          reason: `实际值 "${actualValue}" 不等于期望值 "${expectedValue}"`
        }
      }
      break
    case 'not_equals':
      // 只有当值不等于期望值时才正常，否则标记为异常
      if (actualValue === expectedValue) {
        return {
          isValid: false,
          reason: `实际值 "${actualValue}" 等于期望值 "${expectedValue}"，但期望不等于`
        }
      }
      break
    case 'contains':
      // 只有当值包含期望值时才正常，否则标记为异常
      if (!actualValue.includes(expectedValue)) {
        return {
          isValid: false,
          reason: `实际值 "${actualValue}" 不包含期望值 "${expectedValue}"`
        }
      }
      break
    case 'not_contains':
      // 只有当值不包含期望值时才正常，否则标记为异常
      if (actualValue.includes(expectedValue)) {
        return {
          isValid: false,
          reason: `实际值 "${actualValue}" 包含期望值 "${expectedValue}"，但期望不包含`
        }
      }
      break
    default:
      return {
        isValid: false,
        reason: `未知的操作符: ${operator}`
      }
  }

  return {
    isValid: true,
    reason: ''
  }
}

/**
 * 验证响应数据是否符合规则
 * 返回true表示验证通过（正常），返回false表示验证失败（异常）
 * @param responseBody 响应体字符串
 * @param rules 验证规则数组
 * @returns true表示验证通过（正常），false表示验证失败（异常）
 */
function validateResponse(responseBody: string, rules: ResponseValidationRule[]): boolean {
  // 没有规则时认为验证通过
  if (!rules || rules.length === 0) {
    logIfEnabled('📋 没有验证规则，验证通过')
    return true
  }

  // 过滤出启用的规则
  const enabledRules = rules.filter(rule => rule.enabled)
  if (enabledRules.length === 0) {
    logIfEnabled('📋 没有启用的验证规则，验证通过')
    return true
  }

  try {
    const responseData = JSON.parse(responseBody)
    logIfEnabled('🔍 开始响应验证')
    logIfEnabled('📋 响应数据:', responseData)
    logIfEnabled('📏 启用的验证规则数量:', enabledRules.length)

    for (const rule of enabledRules) {
      logIfEnabled(`\n🔎 验证规则: ${rule.key} ${rule.operator} ${rule.expectedValue}`)

      // 获取响应数据中的实际值
      const actualValue = responseData[rule.key]
      const expectedValue = rule.expectedValue

      // 统一转换为字符串进行比较，处理各种数据类型
      const actualValueStr = actualValue !== undefined && actualValue !== null ? String(actualValue) : ''
      const expectedValueStr = String(expectedValue)

      logIfEnabled(`📊 实际值: ${actualValue} (类型: ${typeof actualValue})`)
      logIfEnabled(`🎯 期望值: ${expectedValue} (类型: ${typeof expectedValue})`)
      logIfEnabled(`🔄 转换后比较: "${actualValueStr}" vs "${expectedValueStr}"`)

      // 执行验证逻辑
      const validationResult = performValidation(actualValueStr, expectedValueStr, rule.operator)

      if (!validationResult.isValid) {
        logIfEnabled(`❌ 验证失败: ${validationResult.reason}，标记为异常`)
        return false // 任何一个规则失败都标记为异常
      } else {
        logIfEnabled(`✅ 规则通过: ${rule.key}`)
      }
    }

    logIfEnabled('🎉 所有验证规则通过，响应正常')
    return true // 返回true表示验证通过，不需要标记为异常
  } catch (error) {
    logIfEnabled('💥 JSON解析失败:', error)
    // JSON解析失败，认为验证失败，标记为异常
    return false
  }
}

// 全局状态
let isMonitoring = false
let currentConfig: MonitorConfig | null = null
let requestsCache: NetworkRequest[] = []

/**
 * 控制台日志输出函数
 */
function logIfEnabled(...args: any[]): void {
  if (currentConfig?.enableConsoleLog) {
    console.log(...args)
  }
}

function warnIfEnabled(...args: any[]): void {
  if (currentConfig?.enableConsoleLog) {
    console.warn(...args)
  }
}

function errorIfEnabled(...args: any[]): void {
  if (currentConfig?.enableConsoleLog) {
    console.error(...args)
  }
}

/**
 * 广播监听状态变化到所有标签页和popup
 */
function broadcastMonitoringStatus(): void {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, {
          type: 'MONITORING_STATUS_CHANGED',
          isActive: isMonitoring
        }).catch(() => {}) // 忽略错误，某些标签页可能没有content script
      }
    })
  })

  // 同时通过runtime.sendMessage广播，popup可以监听
  chrome.runtime.sendMessage({
    type: 'MONITORING_STATUS_CHANGED',
    isActive: isMonitoring
  }).catch(() => {}) // popup可能未打开，忽略错误

  logIfEnabled('📢 已广播监听状态变化:', isMonitoring)
}

/**
 * 初始化插件
 */
async function initialize(): Promise<void> {
  console.log('🚀 网络请求监听器插件已启动')

  try {
    // 加载存储的配置和请求记录
    const result = await chrome.storage.local.get(['config', 'requests'])
    logIfEnabled('📦 加载的存储数据:', result)

    if (result.config) {
      currentConfig = result.config
      logIfEnabled('⚙️ 加载的配置:', currentConfig)
      // 简化：不再自动启动监听，由用户手动控制
      // isMonitoring 默认为 false，这是唯一的状态源
    }

    if (result.requests) {
      requestsCache = result.requests
      logIfEnabled('📝 加载的请求记录:', requestsCache.length, '条')
    }

    console.log('✅ 插件初始化完成，监听状态:', isMonitoring ? '开启' : '关闭')
  } catch (error) {
    console.error('❌ 初始化失败:', error)
  }
}

/**
 * 开始监听网络请求（仅使用页面脚本拦截）
 */
async function startMonitoring(): Promise<void> {
  if (isMonitoring || !currentConfig) return

  isMonitoring = true
  logIfEnabled(`开始监听API前缀: ${currentConfig.apiPrefixes.join(', ')}`)

  // 应用URL重定向规则
  if (currentConfig.urlReplaceRules && currentConfig.urlReplaceRules.length > 0) {
    await updateNetRequestRules(currentConfig.urlReplaceRules)
  }

  // 注入content script到符合域名配置的标签页并发送API前缀配置
  try {
    const tabs = await chrome.tabs.query({})  // 获取所有标签页，不只是活动的
    logIfEnabled(`找到 ${tabs.length} 个标签页，开始检查并注入content script`)

    for (const tab of tabs) {
      if (tab.id && tab.url) {
        // 检查是否应该在此标签页注入content script
        const shouldInject = shouldInjectContentScript(tab.url, currentConfig.domainConfig, currentConfig.domainBlacklist, currentConfig.pageBlacklist)
        
        if (!shouldInject) {
          logIfEnabled(`跳过标签页（域名不匹配或在黑名单中）: ${tab.url}`)
          
          // 如果标签页在黑名单中，尝试停止已存在的监听
          try {
            await chrome.tabs.sendMessage(tab.id, { type: 'STOP_MONITORING' })
            logIfEnabled(`⛔ 已通知黑名单标签页停止监听: ${tab.url}`)
          } catch {
            // 标签页可能没有 content script，忽略错误
          }
          
          continue
        }

        try {
          // 先尝试发送消息检查content script是否已存在
          try {
            await chrome.tabs.sendMessage(tab.id, { type: 'PING' })
            logIfEnabled(`Content script已存在于标签页: ${tab.url}`)
          } catch {
            // Content script不存在，需要注入
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              files: ['content-script.js']
            })
            logIfEnabled(`Content script注入成功: ${tab.url}`)
          }

          // 发送API前缀配置到content script
          try {
            await chrome.tabs.sendMessage(tab.id, {
              type: 'UPDATE_MONITORING_API_PREFIXES',
              payload: currentConfig.apiPrefixes
            })
            logIfEnabled(`API前缀配置发送成功到 ${tab.url}: ${currentConfig.apiPrefixes.join(', ')}`)
          } catch (error) {
            logIfEnabled(`API前缀配置发送失败到 ${tab.url}:`, error)
          }
        } catch (error) {
          logIfEnabled(`处理标签页失败 ${tab.url}:`, error)
        }
      }
    }
  } catch (error) {
    logIfEnabled('注入content script时出错:', error)
  }

  // 广播监听状态变化到所有标签页（包括popup）
  broadcastMonitoringStatus()
}

/**
 * 停止监听网络请求（仅清除页面脚本拦截）
 */
async function stopMonitoring(): Promise<void> {
  if (!isMonitoring) return

  isMonitoring = false
  logIfEnabled('停止监听网络请求')

  // 清除URL重定向规则
  try {
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules()
    const ruleIdsToRemove = existingRules.map(rule => rule.id)

    if (ruleIdsToRemove.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ruleIdsToRemove
      })
      logIfEnabled('🔄 已清除所有URL重定向规则')
    }
  } catch (error) {
    console.error('清除URL重定向规则失败:', error)
  }

  // 通知所有标签页停止监听并恢复原始方法
  try {
    const tabs = await chrome.tabs.query({})
    for (const tab of tabs) {
      if (tab.id && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('chrome-extension://')) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'STOP_MONITORING'
          })
          logIfEnabled(`已通知标签页停止监听: ${tab.url}`)
        } catch (error) {
          // 忽略无法发送消息的标签页（可能没有content script）
        }
      }
    }
  } catch (error) {
    logIfEnabled('通知标签页停止监听时出错:', error)
  }

  // 广播监听状态变化到所有标签页（包括popup）
  broadcastMonitoringStatus()
}

/**
 * 添加请求记录
 */
async function addRequestRecord(request: NetworkRequest): Promise<void> {
  requestsCache.unshift(request)

  // 限制记录数量
  if (currentConfig?.maxRecords && requestsCache.length > currentConfig.maxRecords) {
    requestsCache = requestsCache.slice(0, currentConfig.maxRecords)
  }

  // 保存到存储
  await saveRequestsToStorage()

  // 通知popup更新
  try {
    chrome.runtime.sendMessage({ type: 'REQUEST_ADDED', payload: request })
  } catch (error) {
    // popup可能未打开，忽略错误
  }
}

/**
 * 保存请求记录到存储
 */
async function saveRequestsToStorage(): Promise<void> {
  const storageData: StorageData = {
    config: currentConfig!,
    requests: requestsCache,
    lastUpdated: Date.now()
  }

  await chrome.storage.local.set({ requests: requestsCache, lastUpdated: storageData.lastUpdated })
}

/**
 * 获取HTTP状态码对应的文本
 */
function getStatusText(statusCode: number): string {
  const statusTexts: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    204: 'No Content',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    500: 'Internal Server Error',
    502: 'Bad Gateway',
    503: 'Service Unavailable'
  }

  return statusTexts[statusCode] || 'Unknown'
}

// 统一的消息处理
chrome.runtime.onMessage.addListener((message: any, _sender, sendResponse) => {
  // 处理来自popup的消息
  if (message.type && ['START_MONITORING', 'STOP_MONITORING', 'GET_REQUESTS', 'GET_MONITORING_STATUS', 'CLEAR_REQUESTS', 'UPDATE_CONFIG'].includes(message.type)) {
    handleMessage(message as Message).then(sendResponse).catch(error => {
      console.error('Message handling error:', error)
      sendResponse({ success: false, error: error.message || '未知错误' })
    })
    return true // 保持消息通道开放
  }

  // 处理数据广播请求
  if (message.type === 'BROADCAST_DATA_UPDATE') {
    // 广播数据更新到所有扩展页面
    chrome.runtime.sendMessage({
      type: 'DATA_SYNC_RESPONSE',
      requests: message.requests,
      config: message.config
    }).catch(() => {}) // 忽略错误，可能没有其他页面在监听

    sendResponse({ success: true })
    return
  }

  // 处理数据同步请求
  if (message.type === 'DATA_SYNC_REQUEST') {
    // 响应数据同步请求
    sendResponse({
      success: true,
      requests: requestsCache,
      config: currentConfig
    })
    return
  }

  // 处理强制折叠请求
  if (message.type === 'FORCE_COLLAPSE_MODULES') {
    console.log('📨 [BACKGROUND] 收到强制折叠请求，转发到popup')
    // 转发强制折叠消息到popup（如果popup打开）
    chrome.runtime.sendMessage({
      type: 'FORCE_COLLAPSE_MODULES',
      headerFullyCollapsed: message.headerFullyCollapsed,
      configFullyCollapsed: message.configFullyCollapsed
    }).catch(() => {
      console.log('📨 [BACKGROUND] popup未打开，无法转发折叠消息')
    })

    sendResponse({ success: true })
    return
  }

  if (message.type === 'GET_SIDEBAR_STATUS') {
    // 发送当前状态到浮动侧边栏
    const stats = {
      total: requestsCache.length,
      errors: requestsCache.filter(req => req.status >= 400 || req.isValidationError).length
    }

    // 发送状态更新到所有content scripts
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: 'MONITORING_STATUS_CHANGED',
            isActive: isMonitoring
          }).catch(() => {}) // 忽略错误，某些标签页可能没有content script

          chrome.tabs.sendMessage(tab.id, {
            type: 'REQUEST_STATS_UPDATED',
            total: stats.total,
            errors: stats.errors
          }).catch(() => {})

          chrome.tabs.sendMessage(tab.id, {
            type: 'RECENT_REQUESTS_UPDATED',
            requests: requestsCache.slice(0, 5)
          }).catch(() => {})
        }
      })
    })

    sendResponse({ success: true })
    return
  }

  // 处理新悬浮球和DevTools侧边栏相关消息
  if (message.type === 'GET_FLOATING_BALL_STATUS' || message.type === 'GET_DEVTOOLS_SIDEBAR_STATUS') {
    // 发送当前状态到新组件
    const stats = {
      total: requestsCache.length,
      errors: requestsCache.filter(req => req.status >= 400 || req.isValidationError).length
    }

    // 发送状态更新到所有content scripts
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: 'MONITORING_STATUS_CHANGED',
            isActive: isMonitoring
          }).catch(() => {})

          chrome.tabs.sendMessage(tab.id, {
            type: 'REQUEST_STATS_UPDATED',
            total: stats.total,
            errors: stats.errors
          }).catch(() => {})

          chrome.tabs.sendMessage(tab.id, {
            type: 'RECENT_REQUESTS_UPDATED',
            requests: requestsCache.slice(0, 20)
          }).catch(() => {})
        }
      })
    })

    sendResponse({ success: true })
    return
  }

  if (message.type === 'TOGGLE_DEVTOOLS_SIDEBAR') {
    // 转发消息到所有content scripts
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: 'TOGGLE_DEVTOOLS_SIDEBAR'
          }).catch(() => {})
        }
      })
    })
    sendResponse({ success: true })
    return
  }

  // 处理来自content script的网络请求拦截消息
  if (message.type === 'NETWORK_REQUEST_INTERCEPTED') {
    const request: NetworkRequest = message.payload
    logIfEnabled('📨 收到页面脚本拦截消息:', {
      url: request.url,
      method: request.method,
      status: request.status,
      responseBodyLength: request.responseBody ? request.responseBody.length : 0,
      responseBodyPreview: request.responseBody ? request.responseBody.substring(0, 100) : '[无响应体]'
    })

    if (currentConfig && matchesAnyApiPrefix(request.url, currentConfig.apiPrefixes)) {
      logIfEnabled('✅ URL匹配API前缀，开始处理页面脚本请求')
      logIfEnabled('🌐 请求详情:', request.url, '状态:', request.status)
      logIfEnabled('📄 响应体长度:', request.responseBody ? request.responseBody.length : 0)

      // 检查是否已有相同的记录（通过URL和时间戳去重）
      const existingIndex = requestsCache.findIndex(req =>
        req.url === request.url &&
        Math.abs(req.timestamp - request.timestamp) < 5000 // 5秒内的请求认为是同一个
      )

      if (existingIndex !== -1) {
        // 已有相同记录，检查是否需要更新
        if (request.responseBody && 
            request.responseBody.length > 0 &&
            !request.responseBody.startsWith('[')) {
          logIfEnabled('🔄 更新现有记录:', request.url)
          requestsCache[existingIndex] = request
          // 通知popup更新
          try {
            chrome.runtime.sendMessage({ type: 'REQUEST_UPDATED', payload: request })
          } catch (error) {
            // popup可能未打开，忽略错误
          }
        } else {
          logIfEnabled('⏭️ 跳过重复的请求记录:', request.url)
        }
      } else {
        logIfEnabled('📝 添加新的页面脚本记录:', request.url)
      }

      // 进行响应验证（对所有有响应体的请求进行验证，不限制状态码）
      if (request.responseBody !== undefined &&
          request.responseBody !== null &&
          !request.responseBody.startsWith('[') &&
          currentConfig.responseValidationRules.length > 0) {

        logIfEnabled('🔍 开始响应验证，规则数量:', currentConfig.responseValidationRules.length)
        logIfEnabled('📋 启用的规则:', currentConfig.responseValidationRules.filter(r => r.enabled))
        logIfEnabled('📄 响应体内容:', request.responseBody.substring(0, 200) + (request.responseBody.length > 200 ? '...' : ''))

        const isValid = validateResponse(request.responseBody, currentConfig.responseValidationRules)
        logIfEnabled('✅ 验证结果:', isValid ? '通过' : '失败')

        if (!isValid) {
          request.isValidationError = true
          request.isError = true // 标记为错误请求
          logIfEnabled('⚠️ 请求被标记为验证异常:', request.url)
        } else {
          logIfEnabled('✅ 请求验证通过:', request.url)
        }
      } else {
        const skipReason = !request.responseBody ? '无响应体' :
                          request.responseBody.startsWith('[') ? '响应体读取失败' :
                          currentConfig.responseValidationRules.length === 0 ? '无验证规则' : '未知原因'
        logIfEnabled('⏭️ 跳过验证 - 原因:', skipReason)
        logIfEnabled('📊 响应体状态:', {
          hasResponseBody: !!request.responseBody,
          responseBodyType: typeof request.responseBody,
          responseBodyLength: request.responseBody ? request.responseBody.length : 0,
          responseBodyPreview: request.responseBody ? request.responseBody.substring(0, 50) : 'N/A',
          rulesCount: currentConfig.responseValidationRules.length
        })
      }

      // 根据操作类型决定是添加新记录还是保存更新
      if (existingIndex === -1) {
        addRequestRecord(request)
      } else {
        // 如果是替换或更新操作，需要保存到存储
        saveRequestsToStorage()
      }
    } else {
      logIfEnabled('❌ URL不匹配API前缀，跳过处理:', {
        url: request.url,
        configuredPrefixes: currentConfig ? currentConfig.apiPrefixes : [],
        hasConfig: !!currentConfig
      })
    }
    sendResponse({ success: true })
    return true
  }

  // 其他消息类型
  sendResponse({ success: false, error: '未知的消息类型' })
  return true
})

/**
 * 处理来自popup的消息
 */
async function handleMessage(message: Message): Promise<MessageResponse> {
  try {
    switch (message.type) {
      case 'START_MONITORING':
        // 更新配置并保存（不包含 isActive）
        currentConfig = message.payload
        await chrome.storage.local.set({ config: currentConfig })
        // 开始监听（isMonitoring 是唯一状态源）
        await startMonitoring()
        return { success: true, isMonitoring: isMonitoring }

      case 'STOP_MONITORING':
        // 停止监听（isMonitoring 是唯一状态源）
        await stopMonitoring()
        return { success: true, isMonitoring: isMonitoring }

      case 'GET_REQUESTS':
        return { success: true, data: requestsCache }

      case 'GET_MONITORING_STATUS':
        // 返回真实的监听状态
        return {
          success: true,
          isMonitoring: isMonitoring,
          config: currentConfig
        }

      case 'CLEAR_REQUESTS':
        requestsCache = []
        await chrome.storage.local.set({ requests: [] })
        return { success: true }

      case 'UPDATE_CONFIG':
        // 更新配置并应用URL重定向规则
        currentConfig = message.payload
        await chrome.storage.local.set({ config: currentConfig })

        // 如果正在监听，更新URL重定向规则
        if (isMonitoring && currentConfig && currentConfig.urlReplaceRules) {
          await updateNetRequestRules(currentConfig.urlReplaceRules)
        }

        // 通知所有content scripts配置已更新
        if (currentConfig) {
          chrome.tabs.query({}, (tabs) => {
            tabs.forEach(tab => {
              if (tab.id) {
                chrome.tabs.sendMessage(tab.id, {
                  type: 'CONFIG_UPDATED',
                  config: currentConfig
                }).catch(() => {}) // 忽略错误，某些标签页可能没有content script
              }
            })
          })
        }

        return { success: true }

      case 'REFRESH_CONFIG':
        // 刷新配置：重新应用配置而不重启监听
        currentConfig = message.payload
        await chrome.storage.local.set({ config: currentConfig })

        // 如果正在监听，更新URL重定向规则
        if (isMonitoring && currentConfig && currentConfig.urlReplaceRules) {
          await updateNetRequestRules(currentConfig.urlReplaceRules)
        }

        // 通知所有content scripts刷新配置
        if (currentConfig) {
          chrome.tabs.query({}, (tabs) => {
            tabs.forEach(tab => {
              if (tab.id && tab.url && currentConfig) {
                // 检查黑名单，如果在黑名单中则通知停止监听
                const shouldInject = shouldInjectContentScript(
                  tab.url, 
                  currentConfig.domainConfig, 
                  currentConfig.domainBlacklist, 
                  currentConfig.pageBlacklist
                )

                if (!shouldInject) {
                  // 在黑名单中，通知停止监听
                  chrome.tabs.sendMessage(tab.id, {
                    type: 'STOP_MONITORING'
                  }).catch(() => {})
                  logIfEnabled(`⛔ 标签页在黑名单中，已停止监听: ${tab.url}`)
                } else {
                  // 不在黑名单中，更新配置
                  chrome.tabs.sendMessage(tab.id, {
                    type: 'CONFIG_UPDATED',
                    config: currentConfig
                  }).catch(() => {})
                  
                  // 确保content script已注入并发送API前缀配置
                  chrome.tabs.sendMessage(tab.id, {
                    type: 'UPDATE_MONITORING_API_PREFIXES',
                    payload: currentConfig.apiPrefixes
                  }).catch(() => {})
                  
                  logIfEnabled(`✅ 已刷新标签页配置: ${tab.url}`)
                }
              }
            })
          })
        }

        logIfEnabled('✅ 配置已刷新，已通知所有标签页')
        return { success: true }

      default:
        return { success: false, error: '未知的消息类型' }
    }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '未知错误' }
  }
}

// 移除重复的监听器，使用下面统一的监听器

// 监听标签页激活，确保content script已注入
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  if (isMonitoring && currentConfig) {
    try {
      const tab = await chrome.tabs.get(activeInfo.tabId)
      if (tab.url && shouldInjectContentScript(tab.url, currentConfig.domainConfig, currentConfig.domainBlacklist, currentConfig.pageBlacklist)) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: activeInfo.tabId },
            files: ['content-script.js']
          })
          logIfEnabled(`Content script激活注入成功: ${tab.url}`)
        } catch (error) {
          logIfEnabled(`Content script激活注入失败: ${tab.url}`, error)
        }
      }
    } catch (error) {
      logIfEnabled('获取标签页信息失败:', error)
    }
  }
})

// 监听标签页更新，自动注入content script
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // 只在页面加载完成且正在监听时注入
  if (changeInfo.status === 'complete' && isMonitoring && currentConfig && tab.url) {
    // 检查是否应该在此标签页注入content script
    if (!shouldInjectContentScript(tab.url, currentConfig.domainConfig, currentConfig.domainBlacklist, currentConfig.pageBlacklist)) {
      logIfEnabled(`跳过新标签页（域名不匹配或在黑名单中）: ${tab.url}`)
      return
    }

    try {
      // 先检查content script是否已存在
      try {
        await chrome.tabs.sendMessage(tabId, { type: 'PING' })
        logIfEnabled(`Content script已存在于新标签页: ${tab.url}`)
      } catch {
        // Content script不存在，需要注入
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content-script.js']
        })
        logIfEnabled(`自动注入content script到新标签页: ${tab.url}`)
      }

      // 发送API前缀配置
      await chrome.tabs.sendMessage(tabId, {
        type: 'UPDATE_MONITORING_API_PREFIXES',
        payload: currentConfig.apiPrefixes
      })
    } catch (error) {
      logIfEnabled(`自动注入content script失败: ${tab.url}`, error)
    }
  }
})

// 初始化插件
initialize()
