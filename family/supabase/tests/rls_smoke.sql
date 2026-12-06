-- RLS smoke test: parent creates family, teen joins, outsider sees nothing. Run in CI against a plain Postgres.
\set ON_ERROR_STOP 1
set role authenticated;
set request.uid = '11111111-1111-1111-1111-111111111111';
select create_family('Our family','Chris') as fid \gset
select create_invite(:'fid','teen') as code \gset
set request.uid = '22222222-2222-2222-2222-222222222222';
select join_family(:'code','Teen') is not null as teen_joined;
select role from members where user_id = auth.uid();
-- teen adds a shopping item
insert into list_items (list_id, family_id, text) select id, family_id, 'Milk' from lists where kind='shopping';
select count(*) as teen_sees_items from list_items;
-- teen cannot promote self
\set ON_ERROR_STOP 0
update members set role='parent' where user_id = auth.uid();
insert into chores (family_id,title) values (:'fid','Dishes');
select create_invite(:'fid','parent');
\set ON_ERROR_STOP 1
select role from members where user_id = auth.uid();
-- reused code fails
set request.uid = '33333333-3333-3333-3333-333333333333';
\set ON_ERROR_STOP 0
select join_family(:'code','Stranger');
\set ON_ERROR_STOP 1
select (select count(*) from families) f, (select count(*) from members) m, (select count(*) from list_items) li;
set request.uid = '11111111-1111-1111-1111-111111111111';
insert into chores (family_id,title,rotation) select :'fid','Dishes', array_agg(id) from members;
select count(*) parent_chores from chores;
-- assignment: a member can assign an item to another member of the same family
set request.uid = '22222222-2222-2222-2222-222222222222';
update list_items set assigned_to = (select id from members where display_name = 'Chris') where text = 'Milk';
select count(*) as assigned_items from list_items where assigned_to is not null;
-- push reminders: the private settings table and the server functions are closed to app users
\set ON_ERROR_STOP 0
select * from push_config;
select push_run('wrong-secret');
\set ON_ERROR_STOP 1
select push_public_key() is null as push_key_not_set_yet;
