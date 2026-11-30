import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { CORS } from '../../supabase/functions/_shared/http';
import { FUNCTION_REGION, invokeOptions } from './functionRegion';

/** Żądanie, które biblioteka naprawdę wysyła z naszymi opcjami. */
async function sentRequest() {
  const fetchFn = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
  const client = createClient('http://localhost:1', 'public-key', {
    global: { fetch: fetchFn as unknown as typeof fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await client.functions.invoke('guest-session', invokeOptions({ a: 1 }));
  const [url, init] = fetchFn.mock.calls.at(-1)!;
  return { url: new URL(String(url)), headers: new Headers(init?.headers) };
}

describe('region Edge Functions', () => {
  it('region to Frankfurt — ten sam, co baza', () => {
    expect(FUNCTION_REGION).toBe('eu-central-1');
  });

  it('biblioteka wysyła wskazany region w nagłówku i w adresie', async () => {
    const { url, headers } = await sentRequest();
    expect(headers.get('x-region')).toBe('eu-central-1');
    expect(url.searchParams.get('forceFunctionRegion')).toBe('eu-central-1');
  });

  // Bez tego przeglądarka zablokuje wywołanie na etapie preflight (testy w Node tego nie zauważą).
  it('CORS funkcji dopuszcza każdy nagłówek wysyłany przez przeglądarkę', async () => {
    const allowed = CORS['Access-Control-Allow-Headers'].split(',').map((h) => h.trim().toLowerCase());
    const { headers } = await sentRequest();
    for (const [name] of headers) expect(allowed, `brak „${name}” w Access-Control-Allow-Headers`).toContain(name);
  });

  it('aplikacja wywołuje funkcje wyłącznie przez wspólne miejsce (żadne wywołanie nie omija regionu)', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const offenders = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.startsWith('e2e'))
      .filter((file) => /functions\s*\.\s*invoke|\/functions\/v1\//.test(readFileSync(join(root, file), 'utf8')))
      .map((file) => relative(root, join(root, file)));
    expect(offenders).toEqual(['lib/functions.ts']);
  });
});
