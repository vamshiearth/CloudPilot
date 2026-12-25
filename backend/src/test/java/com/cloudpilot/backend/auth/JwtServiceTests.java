package com.cloudpilot.backend.auth;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTests {

    @ParameterizedTest
    @ValueSource(strings = {"", "change-me", "c2hvcnQ="})
    void missingOrWeakSecretStopsTheApplicationWithInstructions(String secret) {
        var error = assertThrows(IllegalStateException.class, () -> new JwtService(secret, 1000));
        assertTrue(error.getMessage().contains("openssl rand -base64 48"));
    }
}
