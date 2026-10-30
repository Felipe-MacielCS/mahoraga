-- Creates the public.users row for every new auth user (data-model.md).
-- Drizzle can't model triggers, so this is a custom migration.
CREATE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id) VALUES (new.id);
  RETURN new;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM public, anon, authenticated;
