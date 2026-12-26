-- Trial set-up. The area is an approximate box around Wellawatte and the 3-day target is our guess:
-- agree both with the council, along with real team names and public holidays, before going live.
insert into app.councils (id, name, ref_prefix, south, west, north, east)
values ('colombo', 'Wellawatte trial', 'WEL', 6.860, 79.852, 6.892, 79.876);
insert into app.categories (council_id, code, fix_days) values ('colombo', 'not_collected', 3), ('colombo', 'overflowing', 3), ('colombo', 'dumped', 3);
insert into app.teams (council_id, id, name) values ('colombo', 1, 'Team A'), ('colombo', 2, 'Team B');
