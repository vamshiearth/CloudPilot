import { Container, getContainer } from "@cloudflare/containers";

interface Env {
  API: DurableObjectNamespace<Api>;
  ASSETS: Fetcher;
  PUBLIC_URL: string;
  DB_HOST: string;
  DB_USER: string;
  DB_PASSWORD: string;
  JWT_SECRET: string;
}

/** Spring Boot opens its port only when it is ready, which takes a while on a quarter of a processor. */
const START_TIMEOUT_MS = 180_000;

/** The Java backend. It starts on the first request and stops after 15 quiet minutes. */
export class Api extends Container<Env> {
  defaultPort = 8081;
  sleepAfter = "15m";

  // Settings that are not secret live in the Dockerfile
  envVars = {
    SPRING_DATASOURCE_URL: `jdbc:postgresql://${this.env.DB_HOST}:5432/postgres?sslmode=require`,
    SPRING_DATASOURCE_USERNAME: this.env.DB_USER,
    SPRING_DATASOURCE_PASSWORD: this.env.DB_PASSWORD,
    JWT_SECRET: this.env.JWT_SECRET,
    CORS_ALLOWED_ORIGINS: this.env.PUBLIC_URL,
  };

  override async fetch(request: Request): Promise<Response> {
    try {
      await this.ready();
    } catch (error) {
      console.error("The backend did not start", error);
      return Response.json(
        { message: "The server is still starting. Please try again in a moment." },
        { status: 503, headers: { "Retry-After": "10" } },
      );
    }
    return this.containerFetch(request);
  }

  private async ready(): Promise<void> {
    const { status } = await this.getState();
    if (this.ctx.container?.running && status === "healthy") return;

    await this.startAndWaitForPorts({
      ports: this.defaultPort,
      cancellationOptions: {
        instanceGetTimeoutMS: 30_000,
        portReadyTimeoutMS: START_TIMEOUT_MS,
      },
    });
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return getContainer(env.API).fetch(request);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
