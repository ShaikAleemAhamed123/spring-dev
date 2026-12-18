package com.fintech.banking.service;

import com.fintech.banking.domain.AuditRecord;
import com.fintech.banking.repository.AuditRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {

    private final AuditRecordRepository auditRecordRepository;

    public AuditLogService(AuditRecordRepository auditRecordRepository) {
        this.auditRecordRepository = auditRecordRepository;
    }

    /**
     * Suspends any caller transaction and commits in its own physical transaction.
     * Because this is called across a Spring bean boundary, the AOP proxy intercepts it.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public AuditRecord recordAudit(String referenceId, String eventType, String detail) {
        return auditRecordRepository.save(new AuditRecord(referenceId, eventType, detail));
    }
}
