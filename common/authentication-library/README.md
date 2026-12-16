# Common Authentication Library (`authentication-library`)

Reusable Spring Boot 3 security starter registering ordered `SecurityFilterChain` beans (`@Order`):

- **`@Order(1)` Management Chain** (`ManagementSecurityConfig`, always active): matches `management.server.port` when configured, or `management.endpoints.web.base-path` (`/actuator/**`) otherwise.
- **`@Order(2)` Application Chain** (activated by an explicit auth profile; orthogonal to environment profiles such as `local`, `dev`, `perf`, `uat`, `prd`):
  - `no-auth` (Local Dev): permits all requests (`permitAll`), disables CSRF, allows H2 Console frames (`sameOrigin`).
  - `test-auth` (Perf Testing): stateless Bearer authentication via `Authorization: Bearer <token>` (emits a dummy `JwtAuthenticationToken` with a random `perf-<id>@fintech.local` email per request unless `default-principal` is pinned, plus optional custom `claims`, so concurrent perf requests stack as distinct users).
  - `auth` (Deployed `dev` / `uat` / `prd`): Google OAuth2 / OIDC (`oauth2ResourceServer` JWT validation against `https://www.googleapis.com/oauth2/v3/certs` for issuer, audience `client-id`, `email_verified`, and optional `allowed-domains`; automatically enables `oauth2Login` when standard `spring.security.oauth2.client.registration.google.*` client credentials are configured).

## Build & Install

```bash
cd ~/dev/common/authentication-library
mvn install
```

## Consume in a Spring Boot Service

```xml
<dependency>
    <groupId>com.fintech.common</groupId>
    <artifactId>authentication-library</artifactId>
    <version>1.0.0</version>
</dependency>
```

```yaml
# Explicitly pass exactly one auth profile (no-auth, test-auth, auth), optionally combined with an environment profile:
#   SPRING_PROFILES_ACTIVE=dev,auth | perf,test-auth | uat,auth | prd,auth | local,no-auth

common:
  auth:
    public-paths: [/api/health]
    required-roles: [ENGINEER] # optional
    test:
      bearer-token: ${PERF_BEARER_TOKEN:perf-token}
      default-principal: "" # optional; omit for random perf-<id>@fintech.local per request
      default-roles: [ENGINEER]
      claims: {} # optional custom JWT claims
    google:
      client-id: ${GOOGLE_CLIENT_ID:}
      require-verified-email: true
      allowed-domains: []
      default-roles: [ENGINEER]
```
