-- Tymczasowy transport SMTP (na czas rozwoju): dostawa zapisuje, którą drogą wyszedł mail.
alter table public.lead_deliveries drop constraint lead_deliveries_provider_check;
alter table public.lead_deliveries
  add constraint lead_deliveries_provider_check check (provider in ('mailersend', 'smtp', 'mailpit'));
