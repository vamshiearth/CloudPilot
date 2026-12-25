package com.cloudpilot.backend.events;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Records events in the outbox, inside the caller's transaction. The change and its event are
 * saved together or not at all, whether or not Kafka is up. {@link OutboxPublisher} sends them on.
 */
@Service
public class CloudPilotEventProducer {

    private final OutboxEventRepository outbox;
    private final ObjectMapper objectMapper;

    public CloudPilotEventProducer(OutboxEventRepository outbox, ObjectMapper objectMapper) {
        this.outbox = outbox;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void publish(CloudPilotEvent event) {
        outbox.save(new OutboxEvent(
                event.eventId(),
                event.tenantId(),
                objectMapper.writeValueAsString(event)
        ));
    }
}
