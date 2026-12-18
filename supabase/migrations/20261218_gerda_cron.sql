-- Gerda-Wochen-Mail: stündlicher Anstoß aus Supabase (Freigabe Eddy, 18.12.2026).
-- Am 18.12.2026 eingespielt. Das Geheimnis liegt im Vault (gerda_cron_secret, = CRON_SECRET in Vercel)
-- und wird hier NICHT abgelegt; vorher anlegen: select vault.create_secret('<CRON_SECRET>', 'gerda_cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'gerda-wochenmail') then
    perform cron.schedule('gerda-wochenmail', '0 * * * *', $job$
      select net.http_post(
        url := 'https://intern.grabner.design/api/gerda/wochenmail',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'gerda_cron_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 55000);
    $job$);
  end if;
end $$;
