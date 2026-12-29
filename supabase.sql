-- Cole tudo no SQL Editor do Supabase e toque em Run.
create table public.registros (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id      text not null,
  u       bigint not null,
  dados   jsonb not null,
  primary key (user_id, id)
);

-- Cada pessoa só enxerga e altera os próprios registros.
alter table public.registros enable row level security;
create policy "ler os meus"      on public.registros for select to authenticated using (auth.uid() = user_id);
create policy "criar os meus"    on public.registros for insert to authenticated with check (auth.uid() = user_id);
create policy "atualizar os meus" on public.registros for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.registros to authenticated;

-- Um aparelho desatualizado não sobrescreve uma versão mais nova.
create function public.manter_mais_novo() returns trigger language plpgsql as $$
begin
  if new.u < old.u then return null; end if;
  return new;
end $$;
create trigger manter_mais_novo before update on public.registros
  for each row execute function public.manter_mais_novo();
