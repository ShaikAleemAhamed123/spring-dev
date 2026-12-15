package com.fintech.common.auth;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@SpringBootApplication
class TestSecurityApp {

    @RestController
    static class SampleController {

        @GetMapping("/api/public")
        public Map<String, String> publicEndpoint() {
            return Map.of("status", "ok");
        }

        @GetMapping("/api/protected")
        public Map<String, Object> protectedEndpoint(
                Authentication auth,
                @AuthenticationPrincipal Jwt jwt
        ) {
            List<String> roles = auth == null ? List.of() : auth.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .toList();
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("authenticated", auth != null && auth.isAuthenticated());
            body.put("principal", auth != null ? auth.getName() : "anonymous");
            body.put("jwtEmail", jwt != null ? jwt.getClaimAsString("email") : null);
            body.put("jwtClaims", jwt != null ? jwt.getClaims() : Map.of());
            body.put("roles", roles);
            return body;
        }

        @GetMapping("/actuator/health")
        public Map<String, String> actuatorHealth() {
            return Map.of("status", "UP");
        }

        @GetMapping("/dashboard")
        public Map<String, String> dashboard() {
            return Map.of("page", "dashboard");
        }
    }
}
