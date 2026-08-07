-- Optional storage buckets for payment proofs, dispute evidence and avatars.
insert into storage.buckets (id,name,public) values ('avatars','avatars',true) on conflict(id) do nothing;
insert into storage.buckets (id,name,public) values ('payment-proofs','payment-proofs',false) on conflict(id) do nothing;
insert into storage.buckets (id,name,public) values ('dispute-evidence','dispute-evidence',false) on conflict(id) do nothing;

drop policy if exists "avatar public read" on storage.objects;
create policy "avatar public read" on storage.objects for select using(bucket_id='avatars');
drop policy if exists "avatar owner write" on storage.objects;
create policy "avatar owner write" on storage.objects for all to authenticated using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "proof owner read" on storage.objects;
create policy "proof owner read" on storage.objects for select to authenticated using(bucket_id in ('payment-proofs','dispute-evidence') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "proof owner write" on storage.objects;
create policy "proof owner write" on storage.objects for insert to authenticated with check(bucket_id in ('payment-proofs','dispute-evidence') and (storage.foldername(name))[1]=auth.uid()::text);
