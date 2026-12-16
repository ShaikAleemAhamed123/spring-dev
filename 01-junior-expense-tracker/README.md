# 01 — Junior (1–2 YOE): Expense Tracker

A clean, working Spring Boot CRUD service demonstrating **Junior (1–2 YOE)** expectations:
- Building REST controllers (`AccountController`, `ExpenseController`)
- Basic JPA/Hibernate CRUD (`JpaRepository`, `@Entity`, `@ManyToOne`)
- Using `@Autowired` field injection
- Configuring `application.yaml` (H2, `ddl-auto: update`, `show-sql: true`, `server.port: 8081`)

## Run & Test

```bash
cd ~/dev/01-junior-expense-tracker
mvn test
mvn spring-boot:run -Dspring-boot.run.profiles=local,no-auth     # local dev
mvn spring-boot:run -Dspring-boot.run.profiles=local,test-auth   # local perf testing (Authorization: Bearer test-perf-token)
GOOGLE_CLIENT_ID=... mvn spring-boot:run -Dspring-boot.run.profiles=uat,auth  # UAT/PRD Google OAuth2
```

## Demo Requests

```bash
# List accounts
curl -s http://localhost:8081/api/accounts | jq

# Record an expense (deducts from account 1)
curl -s -X POST http://localhost:8081/api/expenses \
  -H "Content-Type: application/json" \
  -d '{"accountId":1,"title":"Laptop Stand","category":"EQUIPMENT","amount":75.00}' | jq

# Filter expenses by category
curl -s "http://localhost:8081/api/expenses?category=FOOD" | jq
```

## Why This Is Below Bar for Fintech / FAANG SDE-2

1. **No `@Transactional` boundary or locking**: Two concurrent `POST /api/expenses` calls on the same account can both read `$2500` and cause a lost update (double-spend).
2. **N+1 queries on `GET /api/expenses`**: Fetching `Expense` with `@ManyToOne` triggers extra queries or relies on default `spring.jpa.open-in-view=true`.
3. **No `@ControllerAdvice`**: Throwing `RuntimeException` returns an unhandled HTTP 500 error instead of structured domain errors.
4. **No security, connection pool sizing, or async offloading**: Uses default Tomcat/Hikari settings and blocks request threads synchronously.
