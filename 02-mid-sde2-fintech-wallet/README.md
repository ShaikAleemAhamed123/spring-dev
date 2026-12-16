# 02 — Mid / SDE-2 (3 YOE Target): Fintech Wallet & Transfer Engine

A crisp, production-styled Spring Boot 3 service demonstrating every **Mid / SDE-2 (3 YOE Target)** topic and the **Definition of Done**.

## Run & Verify

```bash
cd ~/dev/02-mid-sde2-fintech-wallet
mvn test
mvn spring-boot:run -Dspring-boot.run.profiles=local,no-auth      # local dev
mvn spring-boot:run -Dspring-boot.run.profiles=local,test-auth    # local perf testing (Authorization: Bearer test-perf-token)
GOOGLE_CLIENT_ID=... mvn spring-boot:run -Dspring-boot.run.profiles=uat,auth  # UAT/PRD Google OAuth2
```

## Live Demo Commands (Port `8082`, with `test-auth` profile & Bearer Token `test-perf-token`)

```bash
# 1. Public health check
curl -s http://localhost:8082/api/health | jq

# 2. Security filter chain (401 ProblemDetail without token)
curl -s http://localhost:8082/api/wallets | jq

# 3. N+1 vs JOIN FETCH vs @EntityGraph query counts
curl -s -H "Authorization: Bearer test-perf-token" http://localhost:8082/api/wallets/n-plus-one-demo | jq '{strategy, preparedStatementsExecuted}'
curl -s -H "Authorization: Bearer test-perf-token" http://localhost:8082/api/wallets | jq '{strategy, preparedStatementsExecuted}'
curl -s -H "Authorization: Bearer test-perf-token" http://localhost:8082/api/wallets/entity-graph-demo | jq '{strategy, preparedStatementsExecuted}'

# 4. SQL EXPLAIN ANALYZE on indexed ledger_entries(wallet_id, created_at)
curl -s -H "Authorization: Bearer test-perf-token" "http://localhost:8082/api/wallets/explain-demo?walletId=1" | jq

# 5. Concurrent-safe transfer (PESSIMISTIC_WRITE + REQUIRES_NEW audit + @Async receipt)
curl -s -X POST http://localhost:8082/api/transfers \
  -H "Authorization: Bearer test-perf-token" \
  -H "Content-Type: application/json" \
  -d '{"fromWalletId":1,"toWalletId":2,"amount":100.00,"referenceId":"TXN-1001"}' | jq

# 6. Graceful @ControllerAdvice ProblemDetail (422 Insufficient Funds)
curl -s -X POST http://localhost:8082/api/transfers \
  -H "Authorization: Bearer test-perf-token" \
  -H "Content-Type: application/json" \
  -d '{"fromWalletId":1,"toWalletId":2,"amount":999999.00,"referenceId":"TXN-FAIL"}' | jq

# 7. HikariCP + Tomcat + Async pool diagnostics
curl -s -H "Authorization: Bearer test-perf-token" http://localhost:8082/api/diagnostics/pools | jq
```

## SDE-2 "Definition of Done" Cheat Sheet

1. **Why `@Transactional` fails on self-invocation**: Spring wraps beans in a dynamic proxy (`CGLIB`). Calling `this.method()` inside `TransferService` bypasses the proxy, so `@Transactional(propagation = REQUIRES_NEW)` is ignored (`TransactionalPitfallTest`). Calling `AuditLogService.recordAudit(...)` crosses a bean proxy and commits independently.
2. **N+1 fix & `EXPLAIN` plans**: Naive `findAll()` + lazy collection access runs `1 + N` SQL statements. `JOIN FETCH` and `@EntityGraph` drop this to `1` statement (`NPlusOneAndExplainTest`). `idx_ledger_wallet_created` supports index scans in `EXPLAIN`.
3. **`@Version` vs `PESSIMISTIC_WRITE`**: Use `@Version` for low-contention updates (`updateDailyLimitOptimistic`, failing fast with HTTP 409) and `@Lock(LockModeType.PESSIMISTIC_WRITE)` with deterministic ID ordering (`minId -> maxId`) for high-contention transfers (`WalletLockingConcurrencyTest`).
4. **Thread pool & HikariCP sizing**: `tomcat.threads.max=20` > `hikari.maximum-pool-size=10` with `connection-timeout=2000ms` and `open-in-view=false`. Slow downstream receipt calls run on `notificationExecutor` (`@Async`) *after* the DB transaction commits so slow APIs never hold DB connections or starve request threads.
