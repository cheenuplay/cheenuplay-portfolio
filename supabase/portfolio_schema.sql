-- Separate portfolio tables inside the DownShift Supabase project.
-- Does NOT modify or touch any existing DownShift tables.

CREATE TABLE IF NOT EXISTS public.portfolio_visitors (
  id uuid PRIMARY KEY,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 24),
  route text NOT NULL DEFAULT '/' CHECK (route IN ('/', '/home')),
  is_vip boolean NOT NULL DEFAULT false,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  hidden boolean NOT NULL DEFAULT false,
  visit_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portfolio_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL REFERENCES public.portfolio_visitors(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  route text NOT NULL DEFAULT '/' CHECK (route IN ('/', '/home')),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portfolio_push_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 240),
  url text NOT NULL DEFAULT '/',
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  target_visitor_id uuid REFERENCES public.portfolio_visitors(id) ON DELETE SET NULL,
  sent_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portfolio_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row Level Security (strict: no anon access directly; writes/reads go via server API routes)
ALTER TABLE public.portfolio_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_push_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_admins ENABLE ROW LEVEL SECURITY;

-- Table-level grants (required on projects where default Data API grants are disabled).
-- anon stays completely revoked; service_role runs only inside Vercel API routes.
REVOKE ALL ON public.portfolio_visitors FROM anon;
REVOKE ALL ON public.portfolio_push_subscriptions FROM anon;
REVOKE ALL ON public.portfolio_push_logs FROM anon;
REVOKE ALL ON public.portfolio_admins FROM anon;

GRANT ALL ON public.portfolio_visitors TO service_role;
GRANT ALL ON public.portfolio_push_subscriptions TO service_role;
GRANT ALL ON public.portfolio_push_logs TO service_role;
GRANT ALL ON public.portfolio_admins TO service_role;

GRANT SELECT ON public.portfolio_visitors TO authenticated;
GRANT SELECT ON public.portfolio_push_subscriptions TO authenticated;
GRANT SELECT ON public.portfolio_push_logs TO authenticated;
GRANT SELECT ON public.portfolio_admins TO authenticated;

-- Admin-only read policies (useful if querying via authenticated Supabase client)
DROP POLICY IF EXISTS "portfolio_admins_read_self" ON public.portfolio_admins;
CREATE POLICY "portfolio_admins_read_self" ON public.portfolio_admins
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "portfolio_visitors_admin_select" ON public.portfolio_visitors;
CREATE POLICY "portfolio_visitors_admin_select" ON public.portfolio_visitors
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.portfolio_admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "portfolio_push_subs_admin_select" ON public.portfolio_push_subscriptions;
CREATE POLICY "portfolio_push_subs_admin_select" ON public.portfolio_push_subscriptions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.portfolio_admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "portfolio_push_logs_admin_select" ON public.portfolio_push_logs;
CREATE POLICY "portfolio_push_logs_admin_select" ON public.portfolio_push_logs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.portfolio_admins a WHERE a.user_id = auth.uid()));

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_portfolio_visitors_last_seen ON public.portfolio_visitors(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_portfolio_push_subs_visitor ON public.portfolio_push_subscriptions(visitor_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_push_subs_enabled ON public.portfolio_push_subscriptions(enabled) WHERE enabled = true;
