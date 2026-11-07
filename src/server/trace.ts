/**
 * One terminal line per API request: the route, the status, how long it took and which models answered.
 *
 *   [api] POST /api/debate 200 41.2s  sprout=qwen/qwen3.8-27b ×2, hat=google/gemma-4-31b-it ×2, …
 *
 * Never logs request bodies, photos, tokens or recovery codes.
 */
export class Trace {
  private readonly started = performance.now();
  private readonly answered = new Map<string, number>();
  private readonly notes: string[] = [];
  private deferred = false;
  private logged = false;

  constructor(private readonly route: string) {}

  /** A model (or mock) answered, or failed, for `service` (sprout, judge, base…). */
  used(service: string, model: string) {
    const key = `${service}=${model}`;
    this.answered.set(key, (this.answered.get(key) ?? 0) + 1);
  }

  /** A short fact worth seeing in the log line, such as the first answer's raw pick. Never photos, tokens or codes. */
  note(text: string) {
    this.notes.push(text);
  }

  /** For streamed responses: the line is written when the stream ends, not when the response starts. */
  defer() {
    this.deferred = true;
    return (status: number | string) => this.write(status);
  }

  /** Called by `handle` when the handler returns or throws. */
  finish(status: number) {
    if (!this.deferred) this.write(status);
  }

  private write(status: number | string) {
    if (this.logged) return;
    this.logged = true;
    const ms = performance.now() - this.started;
    const took = ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
    const models = [...this.answered].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(", ");
    const notes = this.notes.length ? `  [${this.notes.join("; ")}]` : "";
    console.log(`[api] ${this.route} ${status} ${took}${models ? `  ${models}` : ""}${notes}`);
  }
}
