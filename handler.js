// @param {string} requestUrl, traceId
// @returns {string} 
function handler(requestUrl, traceId) {
    const logConfig = logConfigs.find(item => {
        return item.requestUrls.some(url => requestUrl.startsWith(url));
    })
    return logConfig.logServcie.replace('${}', traceId);
}

const logConfigs = [
    {
        name: "hk-prod-2",
        requestUrls: ['https://service-g.example.com','https://service-admin-g.example.cn'],
        logServcie:'https://devops-grafana-cn.example.com/d/bdpzp3w3jkt8ga/logs-explorer-namespace?orgId=1&from=now-30m&to=now&timezone=browser&var-DS_LOGS=P927F6C9C0E9E772A&var-namespace=service&var-query=${}&var-Filters=',
    },
    {
        name: "hk-prod",
        requestUrls: ['https://service.example.com','https://service-c.example.com','https://service-admin-c.example.cn'],
        logServcie: 'https://sls.console.aliyun.com/lognext/project/k8s-log-c16b25c8890df4764b792c5000319cdbd/logsearch/apps-o-log?slsRegion=cn-hongkong',
    },
    {
        name: "hk-test-1",
        requestUrls: ['https://service-test.example.com','https://service-test-c.example.com','https://api-admin-test-c.example.cn'],
        logServcie: 'https://devops-grafana-cn.example.com/d/bdpzp3w3jkt8ga/logs-explorer-namespace?orgId=1&from=now-30m&to=now&timezone=browser&var-DS_LOGS=PA99883C6F9B009D4&var-namespace=ack-onepilot&var-query=${}&var-Filters=',
    },
    {
        name: "hk-test-2",
        requestUrls: ['https://service-test-g.example.com','https://api-admin-test-g.example.cn'],
        logServcie: 'https://devops-grafana-cn.example.com/d/bdpzp3w3jkt8ga/logs-explorer-namespace?orgId=1&from=now-30m&to=now&timezone=browser&var-DS_LOGS=PF176D923C98F57BA&var-namespace=ack-onepilot&var-query=${}&var-Filters=',
    },
]