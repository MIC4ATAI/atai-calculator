/**
 * Region wykonywania Edge Functions: ten sam, co baza (Frankfurt). Domyślnie funkcja startuje najbliżej wywołującego,
 * więc z daleka każde jej zapytanie do bazy pokonywałoby tę odległość.
 *
 * To preferencja ustawiana przez wywołującego, a nie blokada po stronie serwera ani gwarancja rezydencji danych.
 * Przypięte wywołanie nie przełącza się na inny region w razie awarii (baza i tak jest we Frankfurcie).
 *
 * Wydzielone z functions.ts, żeby dało się testować bez konfiguracji klienta przeglądarkowego.
 */
import { FunctionRegion } from '@supabase/supabase-js';

export const FUNCTION_REGION = FunctionRegion.EuCentral1;

export const invokeOptions = (body: Record<string, unknown>) => ({ body, region: FUNCTION_REGION });
