-- Supabase only: checks for late and unanswered jobs every hour. Run once, after the migrations.
create extension if not exists pg_cron;
select cron.schedule('civicconnect-clock', '7 * * * *', 'select app.run_clock()');
-- Erases old personal details every night.
select cron.schedule('civicconnect-tidy', '37 20 * * *', 'select app.tidy()');
-- At six in the evening in Sri Lanka: garbage is collected tomorrow.
select cron.schedule('civicconnect-remind', '30 12 * * *', 'select app.remind()');
