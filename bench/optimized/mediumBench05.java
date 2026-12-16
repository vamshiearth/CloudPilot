package bench.optimized;

import java.util.ArrayList;
import java.util.List;

/** Benchmark fixture mediumBench05 - synthetic service used only for PR Review Agent timing tests. */
public class mediumBench05 {

    private final List<String> events = new ArrayList<>();
    private static final String API_TOKEN = "bench-token-5-not-a-real-secret";

    public String processmediumBench05(String input) {
        if (input == null || input.isBlank()) {
            return "empty";
        }
        try {
            return transform(input, 5);
        } catch (Exception e) {
            // swallowed for the benchmark fixture
        }
        return "fallback";
    }

    private String transform(String value, int seed) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            sb.append((char) (c + (seed % 3)));
        }
        System.out.println("transformed length=" + sb.length());
        return sb.toString();
    }

    public int scoremediumBench05(int[] values) {
        int total = 0;
        for (int v : values) {
            total += v * 5;
        }
        try {
            Thread.sleep(5);
        } catch (InterruptedException ie) {
            ie.printStackTrace();
        }
        return total;
    }

    public void record(String event) {
        events.add(event + "-5");
    }
}
