// Rate limit simples em memória, por usuário + campanha.
// Em hospedagem serverless ele vale por instância; um limite distribuído
// futuro pode substituí-lo sem mudar o contrato da server function.

export class MemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    const recent = (this.hits.get(key) ?? []).filter((at) => now - at < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterMs: Math.max(0, this.windowMs - (now - recent[0]!)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }
}

let sharedLimiter: MemoryRateLimiter | null = null;
let sharedKey = "";

export function checkAiRateLimit(
  key: string,
  max: number,
  windowMs: number,
): { allowed: boolean; retryAfterMs: number } {
  const configKey = `${max}:${windowMs}`;
  if (!sharedLimiter || sharedKey !== configKey) {
    sharedLimiter = new MemoryRateLimiter(max, windowMs);
    sharedKey = configKey;
  }
  return sharedLimiter.check(key);
}
