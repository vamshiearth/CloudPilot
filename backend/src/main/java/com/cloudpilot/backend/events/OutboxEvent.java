package com.cloudpilot.backend.events;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/** An event waiting to reach Kafka. Saved in the same transaction as the change it describes. */
@Entity
@Table(
        name = "outbox_events",
        indexes = @Index(name = "idx_outbox_events_published", columnList = "published_at, id")
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class OutboxEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_id", nullable = false, unique = true)
    private UUID eventId;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String payload;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    public OutboxEvent(UUID eventId, Long tenantId, String payload) {
        this.eventId = eventId;
        this.tenantId = tenantId;
        this.payload = payload;
        this.createdAt = Instant.now();
    }

    void markPublished() {
        publishedAt = Instant.now();
    }
}
