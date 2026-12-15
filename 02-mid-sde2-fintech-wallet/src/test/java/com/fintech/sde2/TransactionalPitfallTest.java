package com.fintech.sde2;

import com.fintech.sde2.repository.AuditRecordRepository;
import com.fintech.sde2.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("no-auth")
class TransactionalPitfallTest {

    @Autowired
    private TransferService transferService;

    @Autowired
    private AuditRecordRepository auditRecordRepository;

    @Test
    void selfInvocationBypassesProxySoRequiresNewRollsBackWithOuterTransaction() {
        String ref = "REF-SELF-PITFALL";

        assertThatThrownBy(() -> transferService.demonstrateSelfInvocationPitfallAndFail(ref))
                .isInstanceOf(IllegalStateException.class);

        // Because this.saveAuditViaSelfInvocation() bypassed the AOP proxy, REQUIRES_NEW never started
        assertThat(auditRecordRepository.findByReferenceId(ref)).isEmpty();
    }

    @Test
    void crossBeanInvocationUsesProxySoRequiresNewCommitsDespiteOuterRollback() {
        String ref = "REF-PROXY-SUCCESS";

        assertThatThrownBy(() -> transferService.demonstrateProxyInvocationAndFail(ref))
                .isInstanceOf(IllegalStateException.class);

        // AuditLogService was invoked through its Spring AOP proxy, so REQUIRES_NEW committed independently
        assertThat(auditRecordRepository.findByReferenceId(ref))
                .hasSize(1)
                .first()
                .satisfies(r -> assertThat(r.getEventType()).isEqualTo("PROXY_INVOCATION_AUDIT"));
    }
}
