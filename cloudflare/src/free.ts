import { type BackendEnv, forward } from "./backend";

interface Env extends BackendEnv {
  ASSETS: Fetcher;
}

/** The free version: the website is served here, and the Java backend runs on Render. */
export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    return pathname.startsWith("/api/") ? forward(request, env) : env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
