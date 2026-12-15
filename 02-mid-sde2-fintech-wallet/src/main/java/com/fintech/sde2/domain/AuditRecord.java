package com.fintech.sde2.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "audit_records")
public class AuditRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String referenceId;

    @Column(nullable = false)
    private String eventType;

    @Column(nullable = false)
    private String detail;

    @Column(nullable = false)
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
