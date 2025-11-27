/**
 * 修复版本的注入脚本 - 确保响应体能够正确获取
 */

// 防止重复注入
if (window.NETWORK_MONITOR_FIXED_INJECTED) {
  // 静默跳过，不输出日志
} else {
  window.NETWORK_MONITOR_FIXED_INJECTED = true;

  // 全局配置
  let config = {
    enabled: false,
    apiPrefixes: [],
    enableConsoleLog: false,  // 控制台输出控制
    domainConfig: {
      enabled: false,
      domains: []
    },
    domainBlacklist: {
      enabled: false,
      domains: []
    },
    pageBlacklist: {
      enabled: false,
      pages: []
    }
  };

  // 控制台日志函数 - 可控制的日志输出
  function log(...args) {
    if (config.enableConsoleLog) {
      console.log(...args);
    }
  }

  function warn(...args) {
    if (config.enableConsoleLog) {
      console.warn(...args);
    }
  }

  function error(...args) {
    if (config.enableConsoleLog) {
      console.error(...args);
    }
  }

  // 工具函数 - 域名匹配（支持多段通配符）
  function matchesDomainConfig(currentDomain, configuredDomains) {
    if (!currentDomain || !configuredDomains || configuredDomains.length === 0) {
      return false;
    }

    // 清理当前域名，移除协议和端口
    const cleanCurrentDomain = currentDomain.replace(/^https?:\/\//, '').split(':')[0];

    return configuredDomains.some(configDomain => {
      // 清理配置的域名
      const cleanConfigDomain = configDomain.replace(/^https?:\/\//, '').split(':')[0];

      // 如果域名模式包含通配符，使用增强的多段匹配
      if (cleanConfigDomain.includes('*')) {
        return matchesWildcardDomain(cleanCurrentDomain, cleanConfigDomain);
      }

      // 精确匹配
      return cleanCurrentDomain === cleanConfigDomain;
    });
  }

  /**
   * 通配符域名匹配（支持多段通配符）
   * 支持格式：
   * - *.example.com （传统格式）
   * - store*.example.* （多段通配符）
   * - api-*.example.* （多个通配符段）
   */
  function matchesWildcardDomain(domain, domainPattern) {
    // 特殊处理传统的 *.example.com 格式（向后兼容）
    if (domainPattern.startsWith('*.') && !domainPattern.substring(2).includes('*')) {
      const baseDomain = domainPattern.substring(2);
      return domain === baseDomain || domain.endsWith('.' + baseDomain);
    }

    // 新的多段通配符匹配逻辑
    // 将域名模式和URL域名按点号分割
    const patternSegments = domainPattern.split('.');
    const domainSegments = domain.split('.');

    // 段数必须相同
    if (patternSegments.length !== domainSegments.length) {
      return false;
    }

    // 逐段匹配
    for (let i = 0; i < patternSegments.length; i++) {
      const patternSegment = patternSegments[i];
      const domainSegment = domainSegments[i];

      // 如果模式段是 *，匹配任意内容
      if (patternSegment === '*') {
        continue;
      }

      // 如果模式段包含 *，使用通配符匹配
      if (patternSegment.includes('*')) {
        const regex = patternSegment
          .replace(/[.+?^${}()|[\]\\]/g, '\\$&')  // 转义特殊字符
          .replace(/\*/g, '.*');  // * 转换为 .*
        const segmentRegex = new RegExp('^' + regex + '$');
        if (!segmentRegex.test(domainSegment)) {
          return false;
        }
      } else {
        // 精确匹配
        if (patternSegment !== domainSegment) {
          return false;
        }
      }
    }

    return true;
  }

  // 检查当前域名是否在黑名单中
  function isInDomainBlacklist() {
    if (!config.domainBlacklist || !config.domainBlacklist.enabled) {
      return false;
    }

    try {
      const currentDomain = window.location.hostname;
      const isBlacklisted = matchesDomainConfig(currentDomain, config.domainBlacklist.domains);
      log(`🔍 域名黑名单检查: ${currentDomain} = ${isBlacklisted}`);
      return isBlacklisted;
    } catch {
      return false;
    }
  }

  // 检查当前页面URL是否在黑名单中
  function isInPageBlacklist() {
    if (!config.pageBlacklist || !config.pageBlacklist.enabled) {
      return false;
    }

    try {
      const currentUrl = window.location.href;
      const isBlacklisted = config.pageBlacklist.pages.some(pattern => {
        return matchesPagePattern(currentUrl, pattern);
      });
      log(`🔍 页面黑名单检查: ${currentUrl} = ${isBlacklisted}`);
      return isBlacklisted;
    } catch {
      return false;
    }
  }

  // 页面URL模式匹配（支持通配符）
  function matchesPagePattern(url, pattern) {
    if (!pattern || !url) return false;

    try {
      // 转义正则表达式特殊字符，但保留 * 作为通配符
      const escapedPattern = pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      
      const regex = new RegExp(`^${escapedPattern}$`);
      return regex.test(url);
    } catch (error) {
      error('页面URL模式匹配失败:', error);
      return false;
    }
  }

  function shouldInjectOnCurrentDomain() {
    // 优先检查黑名单（黑名单优先级最高）
    if (isInDomainBlacklist()) {
      log('⛔ 当前域名在黑名单中，禁止监听');
      return false;
    }

    if (isInPageBlacklist()) {
      log('⛔ 当前页面在黑名单中，禁止监听');
      return false;
    }

    // 如果未启用域名限制，默认不生效（更安全的做法）
    if (!config.domainConfig.enabled) {
      log('🔍 域名限制未启用，检查API前缀是否包含当前域名');
      // 如果域名限制未启用，但API前缀中包含通配符匹配当前域名，则允许注入
      return checkApiPrefixesMatchCurrentDomain();
    }

    try {
      const currentDomain = window.location.hostname;
      const matches = matchesDomainConfig(currentDomain, config.domainConfig.domains);
      log(`🔍 域名匹配检查: ${currentDomain} = ${matches}`);
      return matches;
    } catch {
      return false;
    }
  }

  // 检查API前缀是否匹配当前域名
  function checkApiPrefixesMatchCurrentDomain() {
    if (!config.apiPrefixes || config.apiPrefixes.length === 0) {
      return false;
    }

    try {
      const currentDomain = window.location.hostname;
      log(`🔍 检查API前缀是否匹配当前域名: ${currentDomain}`);

      return config.apiPrefixes.some(prefix => {
        if (prefix.includes('*')) {
          // 从API前缀中提取域名部分进行匹配
          let domainPattern = prefix;

          // 移除协议
          if (domainPattern.startsWith('http://') || domainPattern.startsWith('https://')) {
            domainPattern = domainPattern.replace(/^https?:\/\//, '');
          }

          // 提取域名部分（移除路径）
          domainPattern = domainPattern.split('/')[0];

          if (domainPattern.startsWith('*.')) {
            const baseDomain = domainPattern.substring(2);
            const matches = currentDomain === baseDomain || currentDomain.endsWith('.' + baseDomain);
            log(`🔍 API前缀域名匹配: ${currentDomain} vs ${baseDomain} = ${matches}`);
            return matches;
          }
        }
        return false;
      });
    } catch (error) {
      error('🔍 API前缀域名匹配检查失败:', error);
      return false;
    }
  }

  function shouldMonitor(url) {
    if (!config.enabled || !config.apiPrefixes.length) {
      return false;
    }

    // 检查域名限制
    if (!shouldInjectOnCurrentDomain()) {
      return false;
    }

    return config.apiPrefixes.some(prefix => matchesApiPrefix(url, prefix));
  }

  // API前缀匹配函数（支持通配符）
  function matchesApiPrefix(url, apiPrefix) {
    if (!apiPrefix || !url) return false;

    // 如果是通配符格式
    if (apiPrefix.includes('*')) {
      return matchesWildcardApiPrefix(url, apiPrefix);
    }

    // 传统的前缀匹配
    return url.startsWith(apiPrefix);
  }

  /**
   * 通配符域名段匹配（支持 * 和 ? 通配符）
   * 例如：store* 匹配 store-cdn, store123 等
   */
  function matchesDomainSegment(pattern, segment) {
    // * 匹配任意字符
    if (pattern === '*') return true;
    
    // 没有通配符，精确匹配
    if (!pattern.includes('*') && !pattern.includes('?')) {
      return pattern === segment;
    }
    
    // 将通配符模式转换为正则表达式
    const regexPattern = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')  // 转义特殊字符
      .replace(/\*/g, '.*')  // * 匹配任意字符
      .replace(/\?/g, '.');   // ? 匹配单个字符
    
    const regex = new RegExp('^' + regexPattern + '$');
    return regex.test(segment);
  }

  /**
   * 通配符API前缀匹配（增强版，支持多段通配符）
   * 支持格式：
   * - *.example.com （原有格式）
   * - store*.example.* （多段通配符）
   * - api-*.example.* （多个通配符段）
   */
  function matchesWildcardApiPrefix(url, wildcardPrefix) {
    try {
      log('🔍 [WILDCARD] 通配符匹配:', url, 'vs', wildcardPrefix);

      // 解析URL
      const urlObj = new URL(url);
      log('🔍 [WILDCARD] 解析URL: 域名=', urlObj.hostname, ', 路径=', urlObj.pathname);

      // 处理通配符前缀
      let prefixPattern = wildcardPrefix;
      let protocolRequired = '';

      // 检查是否指定了协议
      if (prefixPattern.startsWith('http://') || prefixPattern.startsWith('https://')) {
        const protocolMatch = prefixPattern.match(/^(https?:\/\/)/);
        if (protocolMatch) {
          protocolRequired = protocolMatch[1];
          prefixPattern = prefixPattern.substring(protocolMatch[1].length);
          log('🔍 [WILDCARD] 检测到协议要求:', protocolRequired);
        }
      }

      // 如果指定了协议，检查协议是否匹配
      if (protocolRequired && !url.startsWith(protocolRequired)) {
        log('🔍 [WILDCARD] 协议不匹配: 要求', protocolRequired, ', 实际', urlObj.protocol + '//');
        return false;
      }

      // 分离域名和路径部分
      const parts = prefixPattern.split('/');
      const domainPattern = parts[0];
      const pathPattern = parts.length > 1 ? '/' + parts.slice(1).join('/') : '';
      log('🔍 [WILDCARD] 域名模式:', domainPattern, ', 路径模式:', pathPattern);

      // 如果域名模式包含通配符，使用增强的多段匹配
      if (domainPattern.includes('*')) {
        const urlDomain = urlObj.hostname;
        
        // 特殊处理传统的 *.example.com 格式（向后兼容）
        if (domainPattern.startsWith('*.') && !domainPattern.substring(2).includes('*')) {
          const baseDomain = domainPattern.substring(2);
          const domainMatches = urlDomain === baseDomain || urlDomain.endsWith('.' + baseDomain);
          log('🔍 [WILDCARD] 传统通配符格式匹配:', urlDomain, 'vs', baseDomain, '=', domainMatches);
          
          if (!domainMatches) {
            return false;
          }
        } else {
          // 新的多段通配符匹配逻辑
          // 将域名模式和URL域名按点号分割
          const patternSegments = domainPattern.split('.');
          const urlSegments = urlDomain.split('.');
          
          log('🔍 [WILDCARD] 域名段匹配: 模式段=', JSON.stringify(patternSegments), ', URL段=', JSON.stringify(urlSegments));
          
          // 段数必须相同（除非使用单独的 * 作为段）
          if (patternSegments.length !== urlSegments.length) {
            // 检查是否所有多余的段都能被 * 匹配
            if (patternSegments.length > urlSegments.length) {
              log('🔍 [WILDCARD] 域名段数不匹配: 模式', patternSegments.length, '段, URL', urlSegments.length, '段');
              return false;
            }
            
            // 如果URL段数更多，检查模式最后一段是否为 *
            const lastPattern = patternSegments[patternSegments.length - 1];
            if (lastPattern !== '*') {
              log('🔍 [WILDCARD] 域名段数不匹配且最后一段不是通配符:', lastPattern);
              return false;
            }
          }
          
          // 逐段匹配
          for (let i = 0; i < patternSegments.length; i++) {
            const patternSeg = patternSegments[i];
            const urlSeg = urlSegments[i];
            
            if (!matchesDomainSegment(patternSeg, urlSeg)) {
              log('🔍 [WILDCARD] 域名段不匹配:', patternSeg, 'vs', urlSeg);
              return false;
            }
            
            log('🔍 [WILDCARD] 域名段匹配成功:', patternSeg, 'vs', urlSeg);
          }
          
          log('🔍 [WILDCARD] 多段通配符域名匹配成功');
        }

        // 如果有路径要求，检查路径是否匹配
        if (pathPattern) {
          const urlPath = urlObj.pathname + urlObj.search;
          
          // 如果路径模式也包含通配符，使用模糊匹配
          if (pathPattern.includes('*')) {
            const pathRegex = pathPattern
              .replace(/[.+^${}()|[\]\\]/g, '\\$&')
              .replace(/\*/g, '.*');
            const regex = new RegExp('^' + pathRegex);
            const pathMatches = regex.test(urlPath);
            log('🔍 [WILDCARD] 路径通配符匹配:', urlPath, 'vs', pathPattern, '=', pathMatches);
            return pathMatches;
          } else {
            const pathMatches = urlPath.startsWith(pathPattern);
            log('🔍 [WILDCARD] 路径前缀匹配:', urlPath, 'vs', pathPattern, '=', pathMatches);
            return pathMatches;
          }
        }

        log('🔍 [WILDCARD] 通配符匹配成功');
        return true;
      }

      return false;
    } catch (error) {
      error('通配符API前缀匹配失败:', error);
      return false;
    }
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  function sendToContentScript(data) {
    try {
      // 详细记录发送的数据
      log('📤 [INJECT-FIXED] 准备发送数据到content script:', {
        url: data.url,
        method: data.method,
        status: data.status,
        hasResponseBody: !!data.responseBody,
        responseBodyLength: data.responseBody ? data.responseBody.length : 0,
        responseBodyPreview: data.responseBody ? data.responseBody.substring(0, 100) : 'N/A',
        responseBodyType: typeof data.responseBody
      });

      // 确保响应体数据完整
      if (data.responseBody && data.responseBody.length > 0 && !data.responseBody.startsWith('[')) {
        log('✅ [INJECT-FIXED] 响应体数据有效，长度:', data.responseBody.length);
      } else {
        warn('⚠️ [INJECT-FIXED] 响应体数据可能无效:', data.responseBody ? data.responseBody.substring(0, 50) : 'null/undefined');
      }

      window.postMessage({
        type: 'NETWORK_REQUEST_INTERCEPTED',
        source: 'network-monitor-fixed',
        data: data
      }, '*');

      log('✅ [INJECT-FIXED] 数据发送成功:', data.url);
    } catch (error) {
      error('❌ [INJECT-FIXED] 发送数据失败:', error);
    }
  }

  // 保存原始方法
  const originalFetch = window.fetch;
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSend = XMLHttpRequest.prototype.send;

  // 标记是否已经重写了全局方法
  let globalMethodsOverridden = false;

  // 检查是否应该重写全局方法
  function shouldOverrideGlobalMethods() {
    // 必须同时满足：启用监听、启用域名限制、当前域名匹配
    return config.enabled && shouldInjectOnCurrentDomain() && config.apiPrefixes.length > 0;
  }

  // 重写全局方法
  function overrideGlobalMethods() {
    if (globalMethodsOverridden) {
      return; // 已经重写过了
    }

    if (!shouldOverrideGlobalMethods()) {
      log('⏭️ [INJECT-FIXED] 不满足重写条件，跳过全局方法重写');
      return;
    }

    log('🔧 [INJECT-FIXED] 开始重写全局网络方法');
    globalMethodsOverridden = true;

    // 重写fetch方法
    overrideFetch();
    // 重写XMLHttpRequest方法
    overrideXMLHttpRequest();
  }

  // 恢复全局方法
  function restoreGlobalMethods() {
    if (!globalMethodsOverridden) {
      return;
    }

    log('🔄 [INJECT-FIXED] 恢复原始全局方法');
    window.fetch = originalFetch;
    XMLHttpRequest.prototype.open = originalXHROpen;
    XMLHttpRequest.prototype.send = originalXHRSend;
    globalMethodsOverridden = false;
  }

  // 重写fetch方法
  function overrideFetch() {
    window.fetch = async function(input, init) {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init && init.method) || 'GET';
    const startTime = Date.now();
    const requestId = generateId();

    // 首先检查是否应该在当前域名生效
    if (!shouldInjectOnCurrentDomain()) {
      return originalFetch.apply(this, arguments);
    }

    log('🌐 [FETCH-FIXED] 拦截请求:', method, url);

    if (!shouldMonitor(url)) {
      log('⏭️ [FETCH-FIXED] 跳过监听:', url);
      return originalFetch.apply(this, arguments);
    }

    log('✅ [FETCH-FIXED] 开始监听:', url);

    try {
      // 获取请求信息
      let requestBody = '';
      let requestHeaders = {};

      if (init) {
        if (init.body) {
          try {
            requestBody = typeof init.body === 'string' ? init.body : String(init.body);
          } catch (e) {
            requestBody = '[Body处理失败]';
          }
        }
        if (init.headers) {
          try {
            if (init.headers instanceof Headers) {
              init.headers.forEach((value, key) => {
                requestHeaders[key] = value;
              });
            } else if (typeof init.headers === 'object') {
              requestHeaders = { ...init.headers };
            }
          } catch (e) {
            warn('⚠️ [FETCH-FIXED] 处理请求头失败:', e);
          }
        }
      }

      // 发起原始请求
      const response = await originalFetch.apply(this, arguments);
      const endTime = Date.now();

      log('📡 [FETCH-FIXED] 收到响应:', response.status, response.statusText);

      // 获取响应头
      const responseHeaders = {};
      try {
        response.headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });
      } catch (e) {
        warn('⚠️ [FETCH-FIXED] 获取响应头失败:', e);
      }

      // 读取响应体 - 改进的响应体获取逻辑
      let responseBody = '';
      try {
        // 总是尝试克隆响应来读取响应体
        const responseClone = response.clone();

        // 方法1：尝试直接读取为文本
        try {
          responseBody = await responseClone.text();
          log('📥 [FETCH-FIXED] 方法1成功：text()读取，长度:', responseBody.length);
        } catch (textError) {
          log('⚠️ [FETCH-FIXED] 方法1失败，尝试方法2:', textError.message);

          // 方法2：尝试读取为ArrayBuffer然后转换
          try {
            const responseClone2 = response.clone();
            const arrayBuffer = await responseClone2.arrayBuffer();
            responseBody = new TextDecoder('utf-8').decode(arrayBuffer);
            log('📥 [FETCH-FIXED] 方法2成功：ArrayBuffer读取，长度:', responseBody.length);
          } catch (bufferError) {
            log('⚠️ [FETCH-FIXED] 方法2失败，尝试方法3:', bufferError.message);

            // 方法3：尝试读取为Blob然后转换
            try {
              const responseClone3 = response.clone();
              const blob = await responseClone3.blob();
              responseBody = await blob.text();
              log('📥 [FETCH-FIXED] 方法3成功：Blob读取，长度:', responseBody.length);
            } catch (blobError) {
              log('❌ [FETCH-FIXED] 所有方法都失败:', blobError.message);
              responseBody = '[响应体读取失败: 所有方法都失败]';
            }
          }
        }

        // 输出响应体内容（总是输出，便于调试）
        if (responseBody && responseBody.length > 0 && !responseBody.startsWith('[')) {
          log('📄 [FETCH-FIXED] 响应体内容预览:', responseBody.substring(0, 200) + (responseBody.length > 200 ? '...' : ''));
          log('📊 [FETCH-FIXED] 响应体总长度:', responseBody.length, '字符');
        } else {
          warn('⚠️ [FETCH-FIXED] 响应体为空或读取失败:', responseBody);
        }
      } catch (error) {
        error('❌ [FETCH-FIXED] 响应体处理完全失败:', error);
        responseBody = '[响应体处理失败: ' + error.message + ']';
      }

      // 构建请求记录
      const networkRequest = {
        id: requestId,
        url: url,
        method: method.toUpperCase(),
        status: response.status,
        statusText: response.statusText,
        requestHeaders: requestHeaders,
        responseHeaders: responseHeaders,
        requestBody: requestBody,
        responseBody: responseBody,
        timestamp: startTime,
        duration: endTime - startTime,
        domain: new URL(url).hostname,
        isError: response.status >= 400
      };

      // 发送到content script
      sendToContentScript(networkRequest);

      return response;
    } catch (error) {
      console.error('❌ [FETCH-FIXED] 请求处理失败:', error);
      throw error;
    }
    };
  }

  // 重写XMLHttpRequest方法
  function overrideXMLHttpRequest() {
    XMLHttpRequest.prototype.open = function(method, url, async, user, pass) {
    // 首先检查是否应该在当前域名生效
    if (!shouldInjectOnCurrentDomain()) {
      return originalXHROpen.apply(this, arguments);
    }

    log('🌐 [XHR-FIXED] 拦截请求:', method, url);

    this._requestInfo = {
      method: method.toUpperCase(),
      url: url,
      startTime: Date.now(),
      requestId: generateId(),
      headers: {},
      body: ''
    };

    this._shouldMonitor = shouldMonitor(url);

    if (this._shouldMonitor) {
      log('✅ [XHR-FIXED] 开始监听:', url);
    } else {
      log('⏭️ [XHR-FIXED] 跳过监听:', url);
    }

    return originalXHROpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function(data) {
    // 首先检查是否应该在当前域名生效
    if (!shouldInjectOnCurrentDomain()) {
      return originalXHRSend.apply(this, arguments);
    }

    if (this._requestInfo && data) {
      try {
        this._requestInfo.body = typeof data === 'string' ? data : String(data);
      } catch (e) {
        this._requestInfo.body = '[Body处理失败]';
      }
    }

    if (this._shouldMonitor && this._requestInfo) {
      log('📤 [XHR-FIXED] 发送请求:', this._requestInfo.method, this._requestInfo.url);

      // 监听响应 - 关键修复点
      const originalOnReadyStateChange = this.onreadystatechange;

      this.onreadystatechange = function() {
        if (this.readyState === 4) { // 请求完成
          const endTime = Date.now();
          log('📡 [XHR-FIXED] 收到响应:', this.status, this.statusText);

          // 获取响应头
          const responseHeaders = {};
          try {
            const headerString = this.getAllResponseHeaders();
            if (headerString) {
              headerString.split('\r\n').forEach(line => {
                const parts = line.split(': ');
                if (parts.length === 2) {
                  responseHeaders[parts[0].toLowerCase()] = parts[1];
                }
              });
            }
          } catch (e) {
            warn('⚠️ [XHR-FIXED] 获取响应头失败:', e);
          }

          // 获取响应体 - 改进的响应体获取逻辑
          let responseBody = '';
          try {
            // 方法1：尝试使用responseText
            if (this.responseText !== undefined && this.responseText !== null && this.responseText !== '') {
              responseBody = this.responseText;
              log('📥 [XHR-FIXED] 方法1成功：responseText读取，长度:', responseBody.length);
            }
            // 方法2：尝试使用response属性
            else if (this.response !== undefined && this.response !== null) {
              if (typeof this.response === 'string') {
                responseBody = this.response;
                log('📥 [XHR-FIXED] 方法2成功：response(string)读取，长度:', responseBody.length);
              } else if (this.response instanceof ArrayBuffer) {
                responseBody = new TextDecoder('utf-8').decode(this.response);
                log('📥 [XHR-FIXED] 方法2成功：response(ArrayBuffer)读取，长度:', responseBody.length);
              } else {
                responseBody = String(this.response);
                log('📥 [XHR-FIXED] 方法2成功：response(转换)读取，长度:', responseBody.length);
              }
            }
            // 方法3：检查是否是特殊的响应类型
            else {
              log('⚠️ [XHR-FIXED] 标准方法无效，检查响应状态');
              log('📊 [XHR-FIXED] 响应状态:', {
                readyState: this.readyState,
                status: this.status,
                responseType: this.responseType,
                responseTextLength: this.responseText ? this.responseText.length : 'null/undefined',
                responseType_: typeof this.response,
                responseValue: this.response
              });
              responseBody = '[无法获取响应体]';
            }

            // 输出响应体内容（总是输出，便于调试）
            if (responseBody && responseBody.length > 0 && !responseBody.startsWith('[')) {
              log('📄 [XHR-FIXED] 响应体内容预览:', responseBody.substring(0, 200) + (responseBody.length > 200 ? '...' : ''));
              log('📊 [XHR-FIXED] 响应体总长度:', responseBody.length, '字符');
            } else {
              warn('⚠️ [XHR-FIXED] 响应体为空或读取失败:', responseBody);
            }
          } catch (error) {
            error('❌ [XHR-FIXED] 响应体读取失败:', error);
            responseBody = '[响应体读取失败: ' + error.message + ']';
          }

          // 构建网络请求记录
          const networkRequest = {
            id: this._requestInfo.requestId,
            url: this._requestInfo.url,
            method: this._requestInfo.method,
            status: this.status,
            statusText: this.statusText,
            requestHeaders: this._requestInfo.headers,
            responseHeaders: responseHeaders,
            requestBody: this._requestInfo.body,
            responseBody: responseBody,
            timestamp: this._requestInfo.startTime,
            duration: endTime - this._requestInfo.startTime,
            domain: new URL(this._requestInfo.url).hostname,
            isError: this.status >= 400
          };

          // 发送到content script
          sendToContentScript(networkRequest);
        }

        // 调用原始的onreadystatechange
        if (originalOnReadyStateChange) {
          originalOnReadyStateChange.apply(this, arguments);
        }
      };
    }

    return originalXHRSend.apply(this, arguments);
    };
  }

  // 监听配置更新
  window.addEventListener('message', function(event) {
    if (event.source !== window) return;

    const { type, source, data } = event.data;
    if (type === 'NETWORK_MONITOR_CONFIG' && source === 'network-monitor-content-script') {
      log('📨 [INJECT-FIXED] 收到配置更新:', data);

      config = {
        enabled: data.enabled || false,
        apiPrefixes: data.apiPrefixes || [],
        enableConsoleLog: data.enableConsoleLog || false,
        domainConfig: data.domainConfig || {
          enabled: true,  // 默认启用域名限制
          domains: []
        },
        domainBlacklist: data.domainBlacklist || {
          enabled: false,
          domains: []
        },
        pageBlacklist: data.pageBlacklist || {
          enabled: false,
          pages: []
        }
      };

      log('🔄 [INJECT-FIXED] 配置已更新:', config);

      // 根据新配置决定是否重写全局方法
      log('🔍 [INJECT-FIXED] 检查是否应该重写全局方法:', {
        enabled: config.enabled,
        domainConfigEnabled: config.domainConfig.enabled,
        domainBlacklistEnabled: config.domainBlacklist.enabled,
        pageBlacklistEnabled: config.pageBlacklist.enabled,
        currentDomain: window.location.hostname,
        currentUrl: window.location.href,
        configuredDomains: config.domainConfig.domains,
        blacklistDomains: config.domainBlacklist.domains,
        blacklistPages: config.pageBlacklist.pages,
        apiPrefixesCount: config.apiPrefixes.length,
        isInDomainBlacklist: isInDomainBlacklist(),
        isInPageBlacklist: isInPageBlacklist(),
        shouldInject: shouldInjectOnCurrentDomain(),
        shouldOverride: shouldOverrideGlobalMethods()
      });

      if (shouldOverrideGlobalMethods()) {
        log('✅ [INJECT-FIXED] 条件满足，开始重写全局方法');
        overrideGlobalMethods();
      } else {
        log('⏭️ [INJECT-FIXED] 条件不满足，恢复或保持原始方法');
        restoreGlobalMethods();
      }
    }
  });

  log('🎉 [INJECT-FIXED] 修复版本注入完成，等待配置更新后决定是否重写全局方法');
}
