export function createNotificationService(supabase) {
  if (!supabase?.auth?.getUser) throw new Error("Supabase client is required.");
  async function requireUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!data?.user) throw new Error("Sign in to view notifications.");
    return data.user;
  }
  async function list({ limit = 50 } = {}) {
    const user = await requireUser();
    const safeLimit = Number.isInteger(limit) ? Math.min(100, Math.max(1, limit)) : 50;
    const { data, error } = await supabase.from("user_notifications")
      .select("id,title,body,kind,entity_type,entity_id,created_at,read_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(safeLimit);
    if (error) throw error;
    return data || [];
  }
  async function markRead(id) {
    const user = await requireUser();
    const { data, error } = await supabase.from("user_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id,read_at")
      .maybeSingle();
    if (error) throw error;
    return data;
  }
  async function markAllRead() {
    const user = await requireUser();
    const { data, error } = await supabase.from("user_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null)
      .select("id");
    if (error) throw error;
    return (data || []).length;
  }
  async function subscribe(callback) {
    const user = await requireUser();
    return supabase.channel("univery-notifications-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_notifications", filter: "user_id=eq." + user.id }, callback)
      .subscribe();
  }
  return Object.freeze({ list, markRead, markAllRead, subscribe });
}
