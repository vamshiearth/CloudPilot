package com.cloudpilot.backend.events;

import com.cloudpilot.backend.telemetry.TenantTelemetry;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.opentelemetry.context.Scope;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.TimeUnit;

/**
 * Sends waiting outbox events to Kafka, oldest first.
 *
 * An event is marked as published only after Kafka confirms it. A crash in between means it is
 * sent twice, never lost, and the Audit Service ignores event IDs it has already saved.
 */
@Component
public class OutboxPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);
    private static final long LOCK_KEY = 7_305_140_021L;
    private static final long MAX_WAIT_SECONDS = 60;
    private static final Duration KEEP_PUBLISHED = Duration.ofDays(7);

    private final OutboxEventRepository outbox;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final String topic;

    private int failures;
    private Instant retryAt = Instant.EPOCH;

    public OutboxPublisher(
            OutboxEventRepository outbox,
            KafkaTemplate<String, String> kafkaTemplate,
            @Value("${cloudpilot.kafka.topic}") String topic,
            MeterRegistry meterRegistry) {

        this.outbox = outbox;
        this.kafkaTemplate = kafkaTemplate;
        this.topic = topic;

        Gauge.builder("cloudpilot.outbox.waiting", outbox, OutboxEventRepository::countByPublishedAtIsNull)
                .description("Events saved with their change but not yet confirmed by Kafka")
                .register(meterRegistry);
    }

    @Scheduled(
            initialDelayString = "${cloudpilot.outbox.interval-ms:1000}",
            fixedDelayString = "${cloudpilot.outbox.interval-ms:1000}"
    )
    @Transactional
    public void publishWaiting() {
        if (Instant.now().isBefore(retryAt) || !outbox.tryLock(LOCK_KEY)) {
            return;
        }

        for (OutboxEvent event : outbox.findTop100ByPublishedAtIsNullOrderByIdAsc()) {
            try (Scope tenant = TenantTelemetry.bindTenant(event.getTenantId())) {
                kafkaTemplate
                        .send(topic, event.getTenantId().toString(), event.getPayload())
                        .get(10, TimeUnit.SECONDS);
                event.markPublished();
                failures = 0;
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception exception) {
                // Stop here. Sending later events first would put them out of order.
                long wait = Math.min(MAX_WAIT_SECONDS, 1L << Math.min(failures++, 6));
                retryAt = Instant.now().plusSeconds(wait);
                log.warn(
                        "Kafka did not accept eventId={}. Events stay in the outbox. Next try in {}s. cause={}",
                        event.getEventId(),
                        wait,
                        exception.toString()
                );
                return;
            }
        }
    }

    @Scheduled(cron = "${cloudpilot.outbox.cleanup-cron:0 17 3 * * *}")
    @Transactional
    public void removeOldPublishedEvents() {
        outbox.deletePublishedBefore(Instant.now().minus(KEEP_PUBLISHED));
    }
}
