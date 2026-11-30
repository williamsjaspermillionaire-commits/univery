-- Tighten table privileges to match the existing row-level policies.
REVOKE ALL ON TABLE public.admin_fraud_flags, public.admin_staff_permissions, public.admin_support_tickets, public.chat_conversations, public.chat_messages, public.chat_participants, public.push_subscriptions, public.rider_live_locations, public.rider_profiles, public.referral_attributions, public.referral_reward_rules, public.campus_event_attendees, public.payment_transactions, public.customer_addresses FROM anon;
REVOKE ALL ON TABLE public.admin_fraud_flags, public.admin_staff_permissions, public.admin_support_tickets, public.chat_conversations, public.chat_messages, public.chat_participants, public.push_subscriptions, public.rider_live_locations, public.rider_profiles, public.referral_attributions, public.referral_reward_rules, public.campus_event_attendees, public.payment_transactions, public.customer_addresses FROM authenticated;
GRANT SELECT ON public.admin_fraud_flags, public.admin_staff_permissions TO authenticated;
GRANT SELECT, INSERT ON public.admin_support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.chat_conversations TO authenticated;
GRANT SELECT, INSERT ON public.chat_messages TO authenticated;
GRANT SELECT, UPDATE ON public.chat_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rider_live_locations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.rider_profiles TO authenticated;
GRANT SELECT ON public.referral_attributions, public.referral_reward_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campus_event_attendees TO authenticated;
GRANT SELECT ON public.payment_transactions TO authenticated;
GRANT SELECT, DELETE ON public.customer_addresses TO authenticated;