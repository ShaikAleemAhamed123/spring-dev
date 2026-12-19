package com.fintech.banking.controller;

import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/diagnostics")
public class DiagnosticsController {

    private final DataSource dataSource;
    private final ThreadPoolTaskExecutor notificationExecutor;
    private final int tomcatMaxThreads;

    public DiagnosticsController(
            DataSource dataSource,
            @Qualifier("notificationExecutor") ThreadPoolTaskExecutor notificationExecutor,
            @Value("${server.tomcat.threads.max:200}") int tomcatMaxThreads
    ) {
        this.dataSource = dataSource;
        this.notificationExecutor = notificationExecutor;
        this.tomcatMaxThreads = tomcatMaxThreads;
    }

    @GetMapping("/pools")
    public Map<String, Object> getPoolDiagnostics() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tomcatMaxWorkerThreads", tomcatMaxThreads);

        if (dataSource instanceof HikariDataSource hikari) {
            HikariPoolMXBean mxBean = hikari.getHikariPoolMXBean();
            Map<String, Object> hikariStats = new LinkedHashMap<>();
            hikariStats.put("poolName", hikari.getPoolName());
            hikariStats.put("maximumPoolSize", hikari.getMaximumPoolSize());
            hikariStats.put("minimumIdle", hikari.getMinimumIdle());
            hikariStats.put("connectionTimeoutMs", hikari.getConnectionTimeout());
            if (mxBean != null) {
                hikariStats.put("activeConnections", mxBean.getActiveConnections());
                hikariStats.put("idleConnections", mxBean.getIdleConnections());
                hikariStats.put("totalConnections", mxBean.getTotalConnections());
                hikariStats.put("threadsAwaitingConnection", mxBean.getThreadsAwaitingConnection());
            }
            result.put("hikariCP", hikariStats);
        }

        result.put("asyncNotificationPool", Map.of(
                "corePoolSize", notificationExecutor.getCorePoolSize(),
                "maxPoolSize", notificationExecutor.getMaxPoolSize(),
                "activeThreads", notificationExecutor.getActiveCount(),
                "queuedTasks", notificationExecutor.getQueueSize()
        ));
        return result;
    }
}
