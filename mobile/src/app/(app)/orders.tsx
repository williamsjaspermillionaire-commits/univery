import { useScreenLoad } from "../../lib/useScreenLoad";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../providers/auth-provider";
import { supabase } from "../../lib/supabase";
import { colors } from "../../ui/theme";

type Order = {
  id: string;
  status: string;
  payment_status: string;
  total_kobo: number | string;
  created_at: string;
};

function formatTotal(value: number | string) {
  const kobo = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(kobo) || kobo < 0) return "Amount unavailable";
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(kobo / 100);
}

export default function OrdersScreen() {
  const { session } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const userId = session?.user.id;
  const loadOrders = useCallback(async () => {
    if (!supabase || !userId) {
      setError("Sign in to view your orders.");
      setLoading(false);
      return;
    }
    setError("");
    try {
      const { data, error: queryError } = await supabase
        .from("orders")
        .select("id,status,payment_status,total_kobo,created_at")
        .eq("customer_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (queryError) throw queryError;
      setOrders((data ?? []) as Order[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useScreenLoad(loadOrders);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadOrders(); }} tintColor={colors.green} />}
    >
      <Text style={styles.eyebrow}>YOUR ACTIVITY</Text>
      <Text style={styles.title}>Orders</Text>
      {loading ? <ActivityIndicator color={colors.green} style={styles.spinner} /> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!loading && !error && orders.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.copy}>Orders placed with your UNIVERY account will appear here.</Text>
        </View>
      ) : null}
      {orders.map((order) => (
        <View key={order.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.orderId}>Order {order.id.slice(0, 8).toUpperCase()}</Text>
            <Text style={styles.total}>{formatTotal(order.total_kobo)}</Text>
          </View>
          <Text style={styles.copy}>{new Date(order.created_at).toLocaleString()}</Text>
          <Text style={styles.status}>{order.status.replaceAll("_", " ")} · {order.payment_status.replaceAll("_", " ")}</Text>
        </View>
      ))}
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: 20, paddingTop: 30, paddingBottom: 32 },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 7 },
  spinner: { marginTop: 30 },
  error: { color: colors.danger, marginTop: 20 },
  empty: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 20 },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 16, borderWidth: 1, marginTop: 12, padding: 16 },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  orderId: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  total: { color: colors.green, fontSize: 14, fontWeight: "800" },
  status: { color: colors.ink, fontSize: 13, fontWeight: "700", marginTop: 9, textTransform: "capitalize" },
});
