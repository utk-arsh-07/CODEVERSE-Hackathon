-- ==============================================================================
-- AgentBreakr — Supabase PostgreSQL Schema
-- ==============================================================================
-- Run this migration in the Supabase SQL Editor.
-- Stores completed agent evaluation reports with unpredictable public IDs.
-- Access is restricted via Row Level Security (RLS) to server-side service_role.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.agent_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    public_id TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    report JSONB NOT NULL,
    CONSTRAINT agent_reports_public_id_length CHECK (char_length(public_id) >= 12 AND char_length(public_id) <= 64)
);

-- Fast lookup index for public shareable report URLs (/api/reports/[publicId])
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_reports_public_id
    ON public.agent_reports (public_id);

-- Index on creation timestamp for operational queries
CREATE INDEX IF NOT EXISTS idx_agent_reports_created_at
    ON public.agent_reports (created_at DESC);

-- Enable Row Level Security (RLS)
-- All database reads and writes are performed server-side using the Supabase
-- secret / service_role key (which bypasses RLS on the backend while keeping
-- the table locked down from any unauthenticated direct client access).
ALTER TABLE public.agent_reports ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct anon/authenticated privileges so all access goes through our Next.js API routes
REVOKE ALL ON TABLE public.agent_reports FROM anon, authenticated;
GRANT ALL ON TABLE public.agent_reports TO service_role;
