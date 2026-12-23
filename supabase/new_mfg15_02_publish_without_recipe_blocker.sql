-- new_mfg15_02: publishing finished stock never reads the recipe, so a missing recipe record (batches started before recipes were linked,
-- e.g. PB-261221-1017) must not block "Push to customer stock". Removes only the line
--   if b.recipe_id is null or b.recipe_snapshot_id is null then ... 'The batch has no recipe on record.' ...
-- from new_batch_publish_check. Every other publish check is unchanged.
do $$
declare def text; needle text := E'  if b.recipe_id is null or b.recipe_snapshot_id is null then v_block := array_append(v_block, ''The batch has no recipe on record.''); end if;\n';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'new_batch_publish_check';
  if (length(def) - length(replace(def, needle, ''))) / length(needle) <> 1 then raise exception 'expected exactly one recipe blocker line'; end if;
  execute replace(def, needle, '');
end $$;
