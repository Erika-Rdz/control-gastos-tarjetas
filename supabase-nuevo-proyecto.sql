-- Control de Gastos: carpeta privada de comprobantes en un proyecto NUEVO de Supabase.
-- Pegar todo en Supabase › SQL Editor › New query › Run.
-- (Antes: Authentication › Third-party auth › agregar Firebase con el Project ID "control-gastos-tarjetas".)

-- 1) Carpeta (bucket) privada "comprobantes", hasta 10 MB por archivo, solo PDF
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

-- 2) Permisos (usuarios con sesión de Firebase de Control de Gastos):
--    - Cada quien sube y borra solo en su propia carpeta (la primera carpeta de la ruta es su UID).
--    - Cualquier usuario con sesión puede abrir comprobantes (los jefes y Cuentas por Pagar
--      necesitan ver los de su equipo; las rutas llevan el UID y no se pueden adivinar).
drop policy if exists "cg_subir_propios" on storage.objects;
drop policy if exists "cg_ver" on storage.objects;
drop policy if exists "cg_cambiar_propios" on storage.objects;
drop policy if exists "cg_borrar_propios" on storage.objects;

create policy "cg_subir_propios" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub'));

create policy "cg_ver" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes');

create policy "cg_cambiar_propios" on storage.objects for update to authenticated
  using (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub'));

create policy "cg_borrar_propios" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (auth.jwt() ->> 'sub'));
