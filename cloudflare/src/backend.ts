export interface BackendEnv {
  BACKEND_URL: string;
}

/** Render stops a free service after 15 quiet minutes. Within 10, there is no need to ask. */
const TRUST_FOR_MS = 10 * 60_000;
const GIVE_UP_AFTER_MS = 170_000;
const ASK_EVERY_MS = 4_000;

let lastAnswer = 0;

/** While a service starts, Render answers for it with a web page. */
function isWaitingPage(response: Response): boolean {
  return response.status >= 500 && (response.headers.get("Content-Type") ?? "").includes("text/html");
}

async function answers(env: BackendEnv): Promise<boolean> {
  try {
    const response = await fetch(new URL("/api/health", env.BACKEND_URL), {
      signal: AbortSignal.timeout(20_000),
    });
    await response.body?.cancel();
    return response.ok && !isWaitingPage(response);
  } catch {
    return false;
  }
}

/** Resolves once the backend is up. False means it did not start in time. */
export async function wake(env: BackendEnv): Promise<boolean> {
  if (Date.now() - lastAnswer < TRUST_FOR_MS) return true;

  const giveUpAt = Date.now() + GIVE_UP_AFTER_MS;
  // A free Worker may make 50 requests per visit
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await answers(env)) {
      lastAnswer = Date.now();
      return true;
    }
    if (Date.now() > giveUpAt) break;
    await scheduler.wait(ASK_EVERY_MS);
  }
  return false;
}

function stillStarting(): Response {
  return Response.json(
    { message: "The server is still starting. Please try again in a moment." },
    { status: 503, headers: { "Retry-After": "10" } },
  );
}

/**
 * Passes a request to the backend. It is held until the backend is awake and then sent once, so
 * a form is never lost in a sleeping server or carried out twice.
 */
export async function forward(request: Request, env: BackendEnv): Promise<Response> {
  if (!(await wake(env))) return stillStarting();

  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  // The site and its API share this address. Without the header the backend sees that too.
  if (headers.get("Origin") === url.origin) headers.delete("Origin");

  const send = () =>
    fetch(new URL(url.pathname + url.search, env.BACKEND_URL), {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
    });

  const response = await send();
  if (!isWaitingPage(response)) {
    lastAnswer = Date.now();
    return response;
  }

  // It went to sleep early, for example because Render restarted it
  lastAnswer = 0;
  if (request.method !== "GET" && request.method !== "HEAD") return stillStarting();
  return (await wake(env)) ? send() : stillStarting();
}
