-- Recheck influencer account standing at both payout creation and approval/payment.
-- This closes the case where an account is suspended after referral qualification.
CREATE OR REPLACE FUNCTION public.admin_create_payout(
  p_payee_id uuid,p_payee_role text,p_amount_kobo bigint,p_notes text DEFAULT NULL::text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_payout_id uuid; v_qualified_referrals bigint; v_active_referred_users bigint; v_unused_referrals bigint;
BEGIN
 IF NOT private.has_admin_permission('finance') THEN RAISE EXCEPTION 'Finance permission required' USING errcode='42501'; END IF;
 IF p_payee_id IS NULL OR p_payee_role NOT IN ('rider','merchant','influencer') THEN RAISE EXCEPTION 'Valid payee and role are required'; END IF;
 IF p_amount_kobo IS NULL OR p_amount_kobo<=0 THEN RAISE EXCEPTION 'Payout amount must be greater than zero'; END IF;
 IF p_notes IS NOT NULL AND pg_catalog.length(p_notes)>500 THEN RAISE EXCEPTION 'Payout notes are too long'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p_payee_id AND ur.role::text=p_payee_role AND ur.status='approved') THEN
  RAISE EXCEPTION 'Payee does not have the selected approved role';
 END IF;
 IF p_payee_role='influencer' THEN
  IF NOT EXISTS(SELECT 1 FROM public.profiles pr WHERE pr.id=p_payee_id AND pr.suspended_at IS NULL) THEN
   RAISE EXCEPTION 'Suspended or unavailable influencer accounts cannot receive payouts';
  END IF;
  SELECT count(*) FILTER(WHERE a.status='qualified' AND a.qualification_reference IS NOT NULL),
         count(DISTINCT a.referred_user_id) FILTER(WHERE pr.suspended_at IS NULL AND EXISTS(SELECT 1 FROM public.analytics_events ae WHERE ae.user_id=a.referred_user_id)),
         count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM public.analytics_events ae WHERE ae.user_id=a.referred_user_id))
  INTO v_qualified_referrals,v_active_referred_users,v_unused_referrals
  FROM public.referral_attributions a LEFT JOIN public.profiles pr ON pr.id=a.referred_user_id
  WHERE a.referrer_id=p_payee_id;
  IF coalesce(v_active_referred_users,0)<5 THEN RAISE EXCEPTION 'Influencer payout requires at least 5 active referred users who have used the app'; END IF;
  IF coalesce(v_qualified_referrals,0)<25 THEN RAISE EXCEPTION 'Influencer payout requires at least 25 successful referrals'; END IF;
  IF coalesce(v_unused_referrals,0)>0 THEN RAISE EXCEPTION 'Every referred user must use the app at least once before influencer payout'; END IF;
 END IF;
 INSERT INTO public.admin_payouts(payee_id,payee_role,amount_kobo,status,notes,created_by)
 VALUES(p_payee_id,p_payee_role,p_amount_kobo,'pending',p_notes,(SELECT auth.uid())) RETURNING id INTO v_payout_id;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
 VALUES((SELECT auth.uid()),'payout.created','admin_payouts',v_payout_id::text,jsonb_build_object('payee_id',p_payee_id,'payee_role',p_payee_role,'amount_kobo',p_amount_kobo,'status','pending'));
 RETURN v_payout_id;
END;$function$;

CREATE OR REPLACE FUNCTION public.admin_update_payout_status(
 p_payout_id uuid,p_next_status text,p_payment_reference text DEFAULT NULL::text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_payout public.admin_payouts%rowtype; v_qualified_referrals bigint; v_active_referred_users bigint; v_unused_referrals bigint;
BEGIN
 IF NOT private.has_admin_permission('finance') THEN RAISE EXCEPTION 'Finance permission required' USING errcode='42501'; END IF;
 SELECT * INTO v_payout FROM public.admin_payouts WHERE id=p_payout_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payout record not found'; END IF;
 IF NOT ((v_payout.status='pending' AND p_next_status IN ('approved','rejected')) OR (v_payout.status='approved' AND p_next_status IN ('paid','rejected'))) THEN
  RAISE EXCEPTION 'Invalid payout status transition';
 END IF;
 IF p_next_status='paid' AND (p_payment_reference IS NULL OR pg_catalog.length(pg_catalog.btrim(p_payment_reference))=0 OR pg_catalog.length(p_payment_reference)>160) THEN
  RAISE EXCEPTION 'A verified transfer reference is required to mark paid';
 END IF;
 IF v_payout.payee_role='influencer' AND p_next_status IN ('approved','paid') THEN
  IF NOT EXISTS(SELECT 1 FROM public.profiles pr WHERE pr.id=v_payout.payee_id AND pr.suspended_at IS NULL) THEN
   RAISE EXCEPTION 'Suspended or unavailable influencer accounts cannot receive payouts';
  END IF;
  SELECT count(*) FILTER(WHERE a.status='qualified' AND a.qualification_reference IS NOT NULL),
         count(DISTINCT a.referred_user_id) FILTER(WHERE pr.suspended_at IS NULL AND EXISTS(SELECT 1 FROM public.analytics_events ae WHERE ae.user_id=a.referred_user_id)),
         count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM public.analytics_events ae WHERE ae.user_id=a.referred_user_id))
  INTO v_qualified_referrals,v_active_referred_users,v_unused_referrals
  FROM public.referral_attributions a LEFT JOIN public.profiles pr ON pr.id=a.referred_user_id
  WHERE a.referrer_id=v_payout.payee_id;
  IF coalesce(v_active_referred_users,0)<5 THEN RAISE EXCEPTION 'Influencer payout requires at least 5 active referred users who have used the app'; END IF;
  IF coalesce(v_qualified_referrals,0)<25 THEN RAISE EXCEPTION 'Influencer payout requires at least 25 successful referrals'; END IF;
  IF coalesce(v_unused_referrals,0)>0 THEN RAISE EXCEPTION 'Every referred user must use the app at least once before influencer payout'; END IF;
 END IF;
 UPDATE public.admin_payouts SET status=p_next_status,
  payment_reference=CASE WHEN p_next_status='paid' THEN pg_catalog.btrim(p_payment_reference) ELSE payment_reference END,
  reviewed_by=(SELECT auth.uid()),updated_at=pg_catalog.statement_timestamp() WHERE id=p_payout_id;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
 VALUES((SELECT auth.uid()),'payout.status_changed','admin_payouts',p_payout_id::text,
  jsonb_build_object('status',v_payout.status,'payment_reference',v_payout.payment_reference),
  jsonb_build_object('status',p_next_status,'payment_reference',CASE WHEN p_next_status='paid' THEN pg_catalog.btrim(p_payment_reference) ELSE v_payout.payment_reference END));
END;$function$;
