package com.cloudpilot.backend.reliability;

import com.cloudpilot.backend.events.CloudPilotEvent;
import com.cloudpilot.backend.events.CloudPilotEventProducer;
import com.cloudpilot.backend.events.CloudPilotEventType;
import com.cloudpilot.backend.events.OutboxEventRepository;
import com.cloudpilot.backend.events.OutboxPublisher;
import com.cloudpilot.backend.events.ProjectCreatedEventData;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.test.EmbeddedKafkaKraftBroker;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTimeout;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Core with Redis and Kafka both unreachable: nothing listens on the ports it is given.
 * PostgreSQL is real. The last test starts a real Kafka broker to show the events arrive.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.data.redis.port=1",
                "spring.kafka.bootstrap-servers=localhost:1",
                "spring.kafka.producer.properties.max.block.ms=300",
                "cloudpilot.rate-limit.burst=1",
                "cloudpilot.rate-limit.per-minute=1"
        }
)
class OutageIntegrationTests {

    private static final String TOPIC = "cloudpilot.events";

    @LocalServerPort
    private int port;

    @Autowired
    private OutboxPublisher publisher;

    @Autowired
    private OutboxEventRepository outbox;

    @Autowired
    private CloudPilotEventProducer producer;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private MeterRegistry metrics;

    @Autowired
    private KafkaAdmin kafkaAdmin;

    @BeforeEach
    void emptyOutbox() {
        jdbc.update("DELETE FROM outbox_events");
    }

    @Test
    void kafkaDownDoesNotHoldUpStartup() {
        // The same call Spring makes at startup to create missing topics.
        // At startup the error is logged and Core carries on. Called directly, it is thrown.
        assertTimeout(Duration.ofSeconds(8), () -> {
            assertThrows(IllegalStateException.class, kafkaAdmin::initialize);
        });
    }

    @Test
    void redisDownUsageIsReadFromPostgres() throws Exception {
        ApiTestClient tenant = new ApiTestClient(port);
        double before = metrics.counter("cloudpilot.redis.fallback", "cache", "subscription-usage").count();

        assertEquals(201, tenant.createProject("Saved without Redis").statusCode());

        assertEquals(1, tenant.usage().get("currentProjects").asInt());
        assertTrue(metrics.counter("cloudpilot.redis.fallback", "cache", "subscription-usage").count() > before);
    }

    @Test
    void redisDownRequestsAreNotRateLimited() throws Exception {
        ApiTestClient tenant = new ApiTestClient(port);
        // The limit is one request a minute, so all but the first would be refused.
        for (int i = 0; i < 5; i++) {
            assertEquals(200, tenant.get("/api/projects").statusCode());
        }
        assertTrue(metrics.counter("cloudpilot.rate.limit", "outcome", "redis_unavailable").count() > 0);
    }

    @Test
    void kafkaDownProjectIsSavedAndItsEventWaits() throws Exception {
        ApiTestClient tenant = new ApiTestClient(port);

        Instant start = Instant.now();
        assertEquals(201, tenant.createProject("Saved without Kafka").statusCode());
        assertTrue(Duration.between(start, Instant.now()).toMillis() < 3000);

        publisher.publishWaiting();
        assertEquals(1, outbox.countByPublishedAtIsNull());
    }

    @Test
    void rolledBackChangeLeavesNoEvent() {
        assertThrows(IllegalStateException.class, () -> transactions.executeWithoutResult(status -> {
            producer.publish(event("never happened"));
            throw new IllegalStateException("the change failed");
        }));
        assertEquals(0, outbox.count());

        // Publishing outside a transaction is a mistake in the code, so it is refused.
        assertThrows(IllegalTransactionStateException.class, () -> producer.publish(event("no transaction")));
    }

    @Test
    void kafkaBackWaitingEventsArriveOnceAndInOrder() throws Exception {
        ApiTestClient tenant = new ApiTestClient(port);
        List<String> names = List.of("First", "Second", "Third");
        for (String name : names) {
            assertEquals(201, tenant.createProject(name).statusCode());
        }
        assertEquals(3, outbox.countByPublishedAtIsNull());

        EmbeddedKafkaKraftBroker broker = new EmbeddedKafkaKraftBroker(1, 3, TOPIC);
        broker.afterPropertiesSet();
        var producers = new DefaultKafkaProducerFactory<String, String>(
                Map.of("bootstrap.servers", broker.getBrokersAsString()),
                new StringSerializer(), new StringSerializer());
        try {
            var connected = new OutboxPublisher(
                    outbox, new KafkaTemplate<>(producers), TOPIC, new SimpleMeterRegistry());
            transactions.executeWithoutResult(status -> connected.publishWaiting());
            transactions.executeWithoutResult(status -> connected.publishWaiting());

            assertEquals(0, outbox.countByPublishedAtIsNull());
            List<ConsumerRecord<String, String>> received = readAll(broker.getBrokersAsString());
            assertEquals(names, received.stream().map(OutageIntegrationTests::projectName).toList());
            assertTrue(received.stream().allMatch(r -> r.key().equals(Long.toString(tenant.tenantId))));
        } finally {
            producers.destroy();
            broker.destroy();
        }
    }

    private static List<ConsumerRecord<String, String>> readAll(String brokers) {
        List<ConsumerRecord<String, String>> received = new ArrayList<>();
        try (var consumer = new KafkaConsumer<>(
                Map.<String, Object>of(
                        "bootstrap.servers", brokers,
                        "group.id", "outage-test",
                        "auto.offset.reset", "earliest"),
                new StringDeserializer(), new StringDeserializer())) {
            consumer.subscribe(List.of(TOPIC));
            Instant deadline = Instant.now().plusSeconds(20);
            while (received.size() < 3 && Instant.now().isBefore(deadline)) {
                consumer.poll(Duration.ofMillis(200)).forEach(received::add);
            }
            // Anything sent twice would show up here.
            consumer.poll(Duration.ofSeconds(1)).forEach(received::add);
        }
        return received;
    }

    private static String projectName(ConsumerRecord<String, String> record) {
        return new ObjectMapper().readTree(record.value()).get("data").get("projectName").asString();
    }

    private static CloudPilotEvent event(String name) {
        return CloudPilotEvent.create(
                CloudPilotEventType.PROJECT_CREATED, 1L, 1L, new ProjectCreatedEventData(1L, name));
    }
}
