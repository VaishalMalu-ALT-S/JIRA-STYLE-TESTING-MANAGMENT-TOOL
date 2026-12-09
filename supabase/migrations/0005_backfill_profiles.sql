-- Accounts registered before the schema existed never fired the profile trigger.
insert into public.profiles (id, email, full_name)
select id, coalesce(email, ''), left(coalesce(raw_user_meta_data->>'full_name', ''), 120) from auth.users
on conflict (id) do nothing;
