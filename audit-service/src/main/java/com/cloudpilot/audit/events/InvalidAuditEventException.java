package com.cloudpilot.audit.events;

/** A message that can never be saved, however often it is retried. */
public class InvalidAuditEventException extends RuntimeException {

    public InvalidAuditEventException(String message) {
        super(message);
    }
}
