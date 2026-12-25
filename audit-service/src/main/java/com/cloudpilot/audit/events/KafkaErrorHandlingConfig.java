package com.cloudpilot.audit.events;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.TopicPartition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.util.backoff.FixedBackOff;
import tools.jackson.core.JacksonException;

/**
 * What happens to an event that could not be saved.
 *
 * If the audit database is down, wait for it, however long that takes. If the message itself is
 * the problem, set it aside in the dead-letter topic so the events behind it are still recorded.
 */
@Configuration
public class KafkaErrorHandlingConfig {

    @Bean
    public NewTopic deadLetterTopic(@Value("${cloudpilot.kafka.dead-letter-topic}") String topic) {
        return TopicBuilder.name(topic).partitions(1).replicas(1).build();
    }

    @Bean
    public DefaultErrorHandler auditErrorHandler(
            KafkaTemplate<String, String> kafkaTemplate,
            MeterRegistry meterRegistry,
            @Value("${cloudpilot.kafka.dead-letter-topic}") String topic,
            @Value("${cloudpilot.audit.retry-interval-ms:1000}") long retryIntervalMs) {

        Counter deadLettered = Counter.builder("cloudpilot.audit.dead.letter")
                .description("Events set aside because they could not be saved")
                .register(meterRegistry);

        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
                kafkaTemplate,
                (record, exception) -> new TopicPartition(topic, 0)
        );

        DefaultErrorHandler handler = new DefaultErrorHandler(
                (record, exception) -> {
                    recoverer.accept(record, exception);
                    deadLettered.increment();
                },
                new FixedBackOff(retryIntervalMs, 2)
        );
        handler.addNotRetryableExceptions(
                InvalidAuditEventException.class,
                JacksonException.class,
                IllegalArgumentException.class
        );
        handler.setBackOffFunction((record, exception) -> isDatabaseDown(exception)
                ? new FixedBackOff(retryIntervalMs, FixedBackOff.UNLIMITED_ATTEMPTS)
                : null);
        return handler;
    }

    private static boolean isDatabaseDown(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof CannotCreateTransactionException
                    || cause instanceof DataAccessResourceFailureException
                    || cause instanceof TransientDataAccessException) {
                return true;
            }
        }
        return false;
    }
}
