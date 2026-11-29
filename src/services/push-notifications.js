import { enablePushNotifications, getExistingPushToken, listenForForegroundPush } from "../firebase.js";

export function createPushNotificationService(supabase) {
  if (!supabase) throw new Error("UNIVERY backend is not configured.");

  async function subscribe() {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error("Sign in before enabling notifications.");

    const { token, permission } = await enablePushNotifications();
    if (!token) return { permission, enabled: false };

    const now = new Date().toISOString();
    const { error } = await supabase.from("push_subscriptions").upsert({
      user_id: user.id,
      token,
      platform: "web",
      updated_at: now,
      last_seen_at: now,
    }, { onConflict: "token" });
    if (error) throw error;
    return { permission, enabled: true };
  }

  async function refresh() {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) return { enabled: false, refreshed: false };
    const token = await getExistingPushToken();
    if (!token) return { enabled: false, refreshed: false };
    const now = new Date().toISOString();
    const { error } = await supabase.from("push_subscriptions").upsert({
      user_id: user.id,
      token,
      platform: "web",
      updated_at: now,
      last_seen_at: now,
    }, { onConflict: "token" });
    if (error) throw error;
    return { enabled: true, refreshed: true };
  }

  async function getStatus() {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) return { enabled: false, count: 0 };
    const { data, error } = await supabase.from("push_subscriptions")
      .select("id,platform,updated_at")
      .eq("user_id", user.id);
    if (error) throw error;
    return { enabled: Boolean(data?.length), count: data?.length || 0 };
  }

  async function unsubscribe() {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) return { enabled: false };
    const token = await getExistingPushToken();
    if (!token) return { enabled: false };
    const { error } = await supabase.from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("token", token);
    if (error) throw error;
    return { enabled: false };
  }

  function onForeground(callback) {
    return listenForForegroundPush(callback);
  }

  return { subscribe, refresh, unsubscribe, getStatus, onForeground };
}
