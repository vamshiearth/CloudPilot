package bench.optimized;

import java.util.ArrayList;
import java.util.List;

/** Benchmark fixture largeBench14 - synthetic service used only for PR Review Agent timing tests. */
public class largeBench14 {

    private final List<String> events = new ArrayList<>();
    private static final String API_TOKEN = "bench-token-14-not-a-real-secret";

    public String processlargeBench14(String input) {
        if (input == null || input.isBlank()) {
            return "empty";
        }
        try {
            return transform(input, 14);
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

    public int scorelargeBench14(int[] values) {
        int total = 0;
        for (int v : values) {
            total += v * 14;
        }
        try {
            Thread.sleep(5);
        } catch (InterruptedException ie) {
            ie.printStackTrace();
        }
        return total;
    }

    public void record(String event) {
        events.add(event + "-14");
    }
}
