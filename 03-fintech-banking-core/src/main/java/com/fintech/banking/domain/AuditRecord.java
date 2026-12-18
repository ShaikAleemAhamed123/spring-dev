package com.fintech.banking.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(
        name = "audit_records",
        indexes = {
                @Index(name = "idx_bank_audit_reference", columnList = "reference_id")
        }
)
public class AuditRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reference_id", nullable = false, length = 80)
    private String referenceId;

    @Column(name = "event_type", nullable = false, length = 60)
    private String eventType;

    @Column(nullable = false, length = 1000)
    private String detail;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected AuditRecord() {
    }

    public AuditRecord(String referenceId, String eventType, String detail) {
        this.referenceId = referenceId;
        this.eventType = eventType;
        this.detail = detail;
    }

    public Long getId() { return id; }
    public String getReferenceId() { return referenceId; }
    public String getEventType() { return eventType; }
    public String getDetail() { return detail; }
    public Instant getCreatedAt() { return createdAt; }
}
