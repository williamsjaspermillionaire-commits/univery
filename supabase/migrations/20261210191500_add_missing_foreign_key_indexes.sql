-- Cover foreign-key columns that currently lack a usable leading index.
-- These indexes support joins, parent-row updates/deletes, and common admin lookups.
CREATE INDEX IF NOT EXISTS ambassador_campaigns_campus_id_fk_idx ON public.ambassador_campaigns (campus_id);
CREATE INDEX IF NOT EXISTS ambassador_campaigns_created_by_fk_idx ON public.ambassador_campaigns (created_by);
CREATE INDEX IF NOT EXISTS campus_ambassadors_approved_by_fk_idx ON public.campus_ambassadors (approved_by);
CREATE INDEX IF NOT EXISTS campus_delivery_zones_created_by_fk_idx ON public.campus_delivery_zones (created_by);
CREATE INDEX IF NOT EXISTS campus_delivery_zones_updated_by_fk_idx ON public.campus_delivery_zones (updated_by);
CREATE INDEX IF NOT EXISTS campus_events_organizer_id_fk_idx ON public.campus_events (organizer_id);
CREATE INDEX IF NOT EXISTS campus_events_university_id_fk_idx ON public.campus_events (university_id);
CREATE INDEX IF NOT EXISTS campus_locations_created_by_fk_idx ON public.campus_locations (created_by);
CREATE INDEX IF NOT EXISTS campus_locations_merged_into_id_fk_idx ON public.campus_locations (merged_into_id);
CREATE INDEX IF NOT EXISTS campus_locations_reviewed_by_fk_idx ON public.campus_locations (reviewed_by);
CREATE INDEX IF NOT EXISTS dispute_evidence_submitted_by_fk_idx ON public.dispute_evidence (submitted_by);
CREATE INDEX IF NOT EXISTS group_order_contributions_group_order_id_fk_idx ON public.group_order_contributions (group_order_id);
CREATE INDEX IF NOT EXISTS group_orders_order_id_fk_idx ON public.group_orders (order_id);
CREATE INDEX IF NOT EXISTS loyalty_transactions_loyalty_account_id_fk_idx ON public.loyalty_transactions (loyalty_account_id);
CREATE INDEX IF NOT EXISTS order_disputes_against_user_id_fk_idx ON public.order_disputes (against_user_id);
CREATE INDEX IF NOT EXISTS order_disputes_assigned_to_fk_idx ON public.order_disputes (assigned_to);
CREATE INDEX IF NOT EXISTS order_disputes_resolved_by_fk_idx ON public.order_disputes (resolved_by);
CREATE INDEX IF NOT EXISTS payment_transactions_customer_id_fk_idx ON public.payment_transactions (customer_id);
CREATE INDEX IF NOT EXISTS role_applications_identity_verified_by_fk_idx ON public.role_applications (identity_verified_by);
CREATE INDEX IF NOT EXISTS role_applications_rider_verified_by_fk_idx ON public.role_applications (rider_verified_by);
CREATE INDEX IF NOT EXISTS subscription_invoices_subscription_id_fk_idx ON public.subscription_invoices (subscription_id);
CREATE INDEX IF NOT EXISTS user_subscriptions_plan_id_fk_idx ON public.user_subscriptions (plan_id);
