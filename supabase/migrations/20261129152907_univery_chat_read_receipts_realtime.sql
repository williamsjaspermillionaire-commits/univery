-- UNIVERY Connect: realtime delivery of read receipts to conversation members.
do $$
begin
  alter publication supabase_realtime add table public.chat_participants;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;
