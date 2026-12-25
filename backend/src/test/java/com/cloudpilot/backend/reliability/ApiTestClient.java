package com.cloudpilot.backend.reliability;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import java.util.UUID;

/** A new organization on the free plan, used through the real HTTP API. */
class ApiTestClient {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private final String baseUrl;
    private String token;
    long tenantId;

    ApiTestClient(int port) throws IOException, InterruptedException {
        baseUrl = "http://localhost:" + port;
        String email = "test-" + UUID.randomUUID() + "@example.test";
        String password = UUID.randomUUID().toString();

        require(201, send("POST", "/api/auth/register", Map.of(
                "email", email,
                "password", password,
                "firstName", "Test",
                "lastName", "Owner",
                "organizationName", "Test " + UUID.randomUUID()
        )));
        JsonNode login = JSON.readTree(require(200, send("POST", "/api/auth/login",
                Map.of("email", email, "password", password))).body());
        token = login.get("token").asString();
        tenantId = login.get("tenantId").asLong();
    }

    HttpResponse<String> createProject(String name) throws IOException, InterruptedException {
        return send("POST", "/api/projects", Map.of("name", name, "description", "Test"));
    }

    HttpResponse<String> get(String path) throws IOException, InterruptedException {
        return send("GET", path, null);
    }

    JsonNode json(String path) throws IOException, InterruptedException {
        return JSON.readTree(require(200, get(path)).body());
    }

    /** Creates something and returns its id. */
    long create(String path, Object body) throws IOException, InterruptedException {
        return JSON.readTree(require(201, send("POST", path, body)).body()).get("id").asLong();
    }

    JsonNode usage() throws IOException, InterruptedException {
        return json("/api/tenants/current/subscription");
    }

    HttpResponse<String> send(String method, String path, Object body)
            throws IOException, InterruptedException {

        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + path))
                .header("Content-Type", "application/json")
                .method(method, body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> require(int status, HttpResponse<String> response) {
        if (response.statusCode() != status) {
            throw new AssertionError("Expected " + status + " but got " + response.statusCode()
                    + ": " + response.body());
        }
        return response;
    }
}
