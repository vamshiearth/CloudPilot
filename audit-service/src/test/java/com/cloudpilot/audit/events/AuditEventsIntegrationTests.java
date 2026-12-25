package com.cloudpilot.audit.events;

import com.cloudpilot.audit.audit.AuditEventRepository;
import com.cloudpilot.audit.audit.AuditEventService;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.test.EmbeddedKafkaBroker;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.BooleanSupplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;

/** The Audit Service with a real Kafka broker and a real PostgreSQL. */
@SpringBootTest(properties = "cloudpilot.audit.retry-interval-ms=100")
@EmbeddedKafka(
        partitions = 1,
        topics = {"cloudpilot.events", "cloudpilot.events.dlt"},
        bootstrapServersProperty = "spring.kafka.bootstrap-servers"
)
class AuditEventsIntegrationTests {

    private static final long TENANT = 42;

    @Autowired
    private KafkaTemplate<String, String> kafka;

    @Autowired
    private AuditEventRepository audit;

    @Autowired
    private EmbeddedKafkaBroker broker;

    @MockitoSpyBean
    private AuditEventService auditEventService;

    @BeforeEach
    void emptyAuditTable() {
        audit.deleteAll();
    }

    @Test
    void badMessagesAreSetAsideAndTheNextEventIsStillSaved() {
        UUID good = UUID.randomUUID();
        UUID wrongTenant = UUID.randomUUID();

        send("42", "not json");
        send("42", "{\"eventId\":\"" + UUID.randomUUID() + "\"}");
        send("99", event(wrongTenant));
        send("42", event(good));

        waitUntil(() -> audit.existsByEventId(good));
        assertEquals(1, audit.count());

        List<ConsumerRecord<String, String>> setAside = deadLetters(3);
        assertEquals("not json", setAside.get(0).value());
        assertTrue(setAside.get(2).value().contains(wrongTenant.toString()));
    }

    @Test
    void eventDeliveredTwiceIsSavedOnce() {
        UUID repeated = UUID.randomUUID();
        UUID next = UUID.randomUUID();

        send("42", event(repeated));
        send("42", event(repeated));
        send("42", event(next));

        waitUntil(() -> audit.existsByEventId(next));
        assertEquals(2, audit.count());
    }

    @Test
    void eventWaitsForTheAuditDatabaseToComeBack() {
        UUID id = UUID.randomUUID();
        var outage = new DataAccessResourceFailureException("audit database is down");
        // Six failures: more than the three tries a message that is itself broken would get.
        doThrow(outage, outage, outage, outage, outage, outage).doCallRealMethod()
                .when(auditEventService).hasAlreadyProcessed(id);

        send("42", event(id));

        waitUntil(() -> audit.existsByEventId(id));
        verify(auditEventService, atLeast(7)).hasAlreadyProcessed(any());
    }

    @Test
    void anOrganizationSeesOnlyItsOwnHistory() {
        UUID own = UUID.randomUUID();
        UUID other = UUID.randomUUID();

        send("42", event(own));
        send("43", event(other).replace("\"tenantId\":" + TENANT, "\"tenantId\":43"));

        waitUntil(() -> audit.existsByEventId(other));
        assertEquals(2, audit.count());
        assertEquals(1, auditEventService.getTenantEvents(TENANT, 0, 20).totalElements());
        assertEquals(1, auditEventService.getTenantEvents(43L, 0, 20).totalElements());
        assertEquals(0, auditEventService.getTenantEvents(44L, 0, 20).totalElements());
    }

    private void send(String key, String value) {
        kafka.send("cloudpilot.events", key, value).join();
    }

    private static String event(UUID id) {
        return """
                {"eventId":"%s","eventType":"PROJECT_CREATED","tenantId":%d,"userId":7,
                 "occurredAt":"%s","data":{"projectId":5,"projectName":"Test"}}
                """.formatted(id, TENANT, Instant.now());
    }

    private List<ConsumerRecord<String, String>> deadLetters(int expected) {
        List<ConsumerRecord<String, String>> found = new ArrayList<>();
        try (var consumer = new KafkaConsumer<>(
                Map.<String, Object>of(
                        "bootstrap.servers", broker.getBrokersAsString(),
                        "group.id", UUID.randomUUID().toString(),
                        "auto.offset.reset", "earliest"),
                new StringDeserializer(), new StringDeserializer())) {
            consumer.subscribe(List.of("cloudpilot.events.dlt"));
            Instant deadline = Instant.now().plusSeconds(20);
            while (found.size() < expected && Instant.now().isBefore(deadline)) {
                consumer.poll(Duration.ofMillis(200)).forEach(found::add);
            }
        }
        assertEquals(expected, found.size());
        return found;
    }

    private static void waitUntil(BooleanSupplier condition) {
        Instant deadline = Instant.now().plusSeconds(20);
        while (!condition.getAsBoolean()) {
            assertTrue(Instant.now().isBefore(deadline), "timed out");
            try {
                Thread.sleep(50);
            } catch (InterruptedException exception) {
                throw new AssertionError(exception);
            }
        }
    }
}
