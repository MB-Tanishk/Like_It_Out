-- Remove the legacy 2-argument overload so PostgREST unambiguously calls the
-- 3-argument Phase A function (p_feedback_text defaults to null).
drop function if exists public.record_campaign_engagement(uuid, text);
notify pgrst, 'reload schema';
