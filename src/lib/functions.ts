import { invokeOptions } from './functionRegion';
import { supabase } from './supabase';

/** Jedyne miejsce wywołań Edge Functions z aplikacji: zawsze w regionie bazy (zob. functionRegion.ts). */
export function invokeFunction<T>(name: string, body: object) {
  return supabase.functions.invoke<T>(name, invokeOptions(body as Record<string, unknown>));
}
