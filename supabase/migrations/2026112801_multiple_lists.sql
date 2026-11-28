begin;

alter table noel_private.lists
  add column if not exists title text not null default 'Liste principale'
    check (length(btrim(title)) between 1 and 60),
  add column if not exists is_primary boolean not null default true;

-- Existing rows remain in place with their gifts, reservations and publications.
drop index if exists noel_private.one_personal_list;
alter table noel_private.lists drop constraint if exists lists_child_id_key;
create unique index if not exists lists_primary_adult on noel_private.lists(owner_id)
  where child_id is null and is_primary;
create unique index if not exists lists_primary_child on noel_private.lists(child_id)
  where child_id is not null and is_primary;
create index if not exists lists_child on noel_private.lists(child_id);

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('noel_private.summary(uuid)'::regprocedure);
  if position('''is_primary''' in definition)=0 then
    if position('''child_id'',x.child_id' in definition)=0 then
      raise exception 'Version de summary incompatible';
    end if;
    execute replace(definition,'''child_id'',x.child_id',
      '''child_id'',x.child_id,''title'',x.title,''is_primary'',x.is_primary');
  end if;

  definition := pg_get_functiondef('noel_private.gift_json(uuid,uuid)'::regprocedure);
  if position('''reserver''' in definition)>0 then
    if position(',''reserver'',case when noel_private.member(f,r.reserver_id) then p.display_name when r.gift_id is not null then ''une personne d’une autre famille'' else null end' in definition)=0 then
      raise exception 'Version de gift_json incompatible';
    end if;
    execute replace(definition,',''reserver'',case when noel_private.member(f,r.reserver_id) then p.display_name when r.gift_id is not null then ''une personne d’une autre famille'' else null end','');
  end if;

  definition := pg_get_functiondef('public.mf_status()'::regprocedure);
  if position('''multiple_lists''' in definition)=0 then
    if position('''version'',2' in definition)=0 then
      raise exception 'Version de mf_status incompatible';
    end if;
    execute replace(definition,'''version'',2','''multiple_lists'',true,''version'',2');
  end if;
end $migration$;

-- Child participation remains valid while any of the child's lists is published.
create or replace function noel_private.clean_child_entries(child uuid)
returns void language plpgsql set search_path='' as $$
begin
  if exists (
    select 1 from noel_private.entries e join noel_private.assignments a using(family_id)
    where e.child_id=child and not exists (
      select 1 from noel_private.lists l join noel_private.publications p on p.list_id=l.id
      where l.child_id=child and p.family_id=e.family_id
    )
  ) then
    raise exception 'Réinitialiser le tirage concerné avant de retirer cet enfant';
  end if;
  delete from noel_private.entries e where e.child_id=child and not exists (
    select 1 from noel_private.lists l join noel_private.publications p on p.list_id=l.id
    where l.child_id=child and p.family_id=e.family_id
  );
end $$;
revoke all on function noel_private.clean_child_entries(uuid) from public,anon,authenticated;

-- Keep the deployed write implementation, including optional gift metadata.
do $migration$
begin
  if to_regprocedure('noel_private.write_before_multiple_lists(text,uuid,uuid,jsonb)') is null then
    alter function public.mf_write(text,uuid,uuid,jsonb) set schema noel_private;
    alter function noel_private.mf_write(text,uuid,uuid,jsonb) rename to write_before_multiple_lists;
  end if;
end $migration$;
revoke all on function noel_private.write_before_multiple_lists(text,uuid,uuid,jsonb)
  from public,anon,authenticated;

create or replace function public.mf_write(p_action text,p_family uuid default null,
  p_id uuid default null,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  source noel_private.lists;
  destination noel_private.lists;
  owner uuid;
  child uuid;
  gift uuid;
  new_id uuid;
  families uuid[];
  label text;
begin
  if p_action in ('create-family','join-family') and coalesce((p_data->>'publish')::boolean,false) then
    -- Older clients can still opt to publish their main list when joining.
    return public.mf_write(p_action,p_family,p_id,p_data||'{"publish":false,"publish_primary":true}');
  end if;

  if p_action in ('create-family','join-family') and coalesce((p_data->>'publish_primary')::boolean,false) then
    declare response jsonb; target_family uuid;
    begin
      response := noel_private.write_before_multiple_lists(p_action,p_family,p_id,p_data-'publish_primary');
      target_family := (response->>'id')::uuid;
      insert into noel_private.publications(list_id,family_id)
        select id,target_family from noel_private.lists
        where owner_id=auth.uid() and child_id is null and is_primary and noel_private.member(target_family)
        on conflict do nothing;
      return response;
    end;
  end if;

  if p_action='reserve' then
    perform noel_private.ready();
    if not noel_private.member(p_family) then raise exception 'Famille non autorisée'; end if;
    perform 1 from noel_private.families where id=p_family for update;
    select list_id into new_id from noel_private.gifts where id=p_id;
    perform 1 from noel_private.lists where id=new_id for update;
    if not exists(select 1 from noel_private.gifts where id=p_id and list_id=new_id) then
      raise exception 'Cette idée a changé de liste. Recharge la page.';
    end if;
    return noel_private.write_before_multiple_lists(p_action,p_family,p_id,p_data);
  end if;

  if p_action not in ('list-create','list-rename','list-duplicate','list-delete','gift-transfer','publish','child-delete') then
    return noel_private.write_before_multiple_lists(p_action,p_family,p_id,p_data);
  end if;

  perform noel_private.ready();
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_action='list-create' then
    owner := auth.uid();
    child := p_id;
  else
    select owner_id,child_id into owner,child from noel_private.lists where id=p_id;
    if not found then raise exception 'Liste non accessible'; end if;
  end if;

  -- Serialize operations that change the set of lists or publications for a recipient.
  perform 1 from public.profiles where id=owner for update;
  if p_action='list-create' then
    if child is not null and not exists (
      select 1 from noel_private.children where id=child and parent_id=owner
    ) then raise exception 'Enfant non accessible'; end if;
  else
    select * into source from noel_private.lists where id=p_id for update;
    if not found or not noel_private.manage(source.id) then raise exception 'Gestion non autorisée'; end if;
  end if;

  if p_action='gift-transfer' then
    select * into destination from noel_private.lists where id=(p_data->>'list_id')::uuid for update;
    if not found or destination.id=source.id or destination.owner_id<>owner
        or destination.child_id is distinct from child or not noel_private.manage(destination.id) then
      raise exception 'Liste de destination non accessible';
    end if;
    gift := (p_data->>'gift_id')::uuid;
    if not exists(select 1 from noel_private.gifts where id=gift and list_id=source.id) then
      raise exception 'Idée non accessible';
    end if;
    if p_data->>'mode'='move' then
      update noel_private.gifts set list_id=destination.id where id=gift;
    elsif p_data->>'mode'='copy' then
      insert into noel_private.gifts select (jsonb_populate_record(null::noel_private.gifts,
        to_jsonb(g)||jsonb_build_object('id',gen_random_uuid(),'list_id',destination.id,'created_at',now()))).*
        from noel_private.gifts g where id=gift;
    else
      raise exception 'Action inconnue';
    end if;
    return '{}';
  end if;

  if owner<>auth.uid() then raise exception 'Parent ou propriétaire requis'; end if;
  if p_action in ('list-create','list-rename','list-duplicate') then
    label := btrim(coalesce(p_data->>'title',''));
    if length(label) not between 1 and 60 then raise exception 'Le nom doit contenir entre 1 et 60 caractères'; end if;
  end if;

  if p_action in ('list-create','list-duplicate') then
    insert into noel_private.lists(owner_id,child_id,title,is_primary)
      values(owner,child,label,false) returning id into new_id;
    if p_action='list-duplicate' then
      insert into noel_private.gifts select (jsonb_populate_record(null::noel_private.gifts,
        to_jsonb(g)||jsonb_build_object('id',gen_random_uuid(),'list_id',new_id))).*
        from noel_private.gifts g where list_id=source.id;
    end if;
    return jsonb_build_object('id',new_id);
  elsif p_action='list-rename' then
    update noel_private.lists set title=label where id=source.id;
  elsif p_action='list-delete' then
    select id into new_id from noel_private.lists
      where owner_id=owner and child_id is not distinct from child and id<>source.id
      order by id limit 1;
    if new_id is null then raise exception 'Crée une autre liste avant de supprimer la dernière'; end if;
    delete from noel_private.lists where id=source.id;
    if source.is_primary then update noel_private.lists set is_primary=true where id=new_id; end if;
    if child is not null then perform noel_private.clean_child_entries(child); end if;
  elsif p_action='publish' then
    select coalesce(array_agg(value::uuid),'{}') into families
      from jsonb_array_elements_text(p_data->'families');
    if exists(select 1 from unnest(families) as f(id) where f.id is null or not noel_private.member(f.id)) then
      raise exception 'Famille non autorisée';
    end if;
    delete from noel_private.managers where list_id=source.id and not family_id=any(families);
    delete from noel_private.publications where list_id=source.id and not family_id=any(families);
    insert into noel_private.publications(list_id,family_id)
      select source.id,f.id from unnest(families) as f(id) on conflict do nothing;
    if child is not null then perform noel_private.clean_child_entries(child); end if;
  elsif p_action='child-delete' then
    return noel_private.write_before_multiple_lists(p_action,p_family,p_id,p_data);
  end if;
  return '{}';
end $$;

revoke all on function public.mf_write(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mf_write(text,uuid,uuid,jsonb) to authenticated;

commit;
