-- Supabase only: checks for late and unanswered jobs every hour. Run once, after the migrations.
create extension if not exists pg_cron;
select cron.schedule('civicconnect-clock', '7 * * * *', 'select app.run_clock()');
