-- 0008: responses_select must use the security-definer helper; a direct subquery on `blocks` runs under the caller's RLS
-- and cannot see rows where the caller is the *blocked* party, so blocks were not honoured for them (found by test:rls).
drop policy if exists responses_select on responses;
create policy responses_select on responses for select to authenticated using (
  user_id = auth.uid()
  or ( is_active_member(circle_id) and has_answered(prompt_id) and moderation = 'approved'
       and not is_blocked_between(auth.uid(), user_id) )
);
