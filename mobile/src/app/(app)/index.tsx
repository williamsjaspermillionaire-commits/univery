import { useScreenLoad } from "../../lib/useScreenLoad";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../providers/auth-provider";
import { supabase } from "../../lib/supabase";
import { colors } from "../../ui/theme";
import { isSafeCloudinaryImageUrl } from "../../../../src/services/catalog.mjs";

type Product = {
  id: string;
  business_id: string;
  category_id: string | null;
  category_name: string | null;
  name: string;
  description: string | null;
  price_kobo: number | string;
  image_path: string | null;
  business_name: string;
};

type Category = {
  id: string;
  name: string;
};

type CatalogState = {
  campus: string;
  fullName: string;
  roles: string[];
  products: Product[];
  categories: Category[];
  businesses: number;
};

function formatNaira(value: number | string) {
  const kobo = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(kobo) || kobo < 0) return "Price unavailable";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);
}

export default function ExploreScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [catalog, setCatalog] = useState<CatalogState | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const userId = session?.user.id;
  const loadCatalog = useCallback(async () => {
    if (!supabase || !userId) {
      setError("Sign in to browse your campus.");
      setLoading(false);
      return;
    }
    setError("");
    try {
      const [profileResult, rolesResult] = await Promise.all([
        supabase.from("profiles").select("campus_id,full_name,onboarding_completed_at").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId).eq("status", "approved"),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (rolesResult.error) throw rolesResult.error;
      if (!profileResult.data?.onboarding_completed_at || !profileResult.data.campus_id) {
        setCatalog({
          campus: "",
          fullName: profileResult.data?.full_name ?? "",
          roles: (rolesResult.data ?? []).map((item) => item.role),
          products: [],
          categories: [],
          businesses: 0,
        });
        setLoading(false);
        return;
      }

      const [campusResult, businessResult] = await Promise.all([
        supabase.from("campuses").select("name").eq("id", profileResult.data.campus_id).maybeSingle(),
        supabase.from("merchant_businesses")
          .select("id,name")
          .eq("campus_id", profileResult.data.campus_id)
          .eq("status", "approved")
          .eq("is_open", true)
          .order("name"),
      ]);
      if (campusResult.error) throw campusResult.error;
      if (businessResult.error) throw businessResult.error;

      const businessIds = (businessResult.data ?? []).map((business) => business.id);
      let products: Product[] = [];
      let categories: Category[] = [];
      if (businessIds.length) {
        const [productResult, categoryResult] = await Promise.all([
          supabase.from("products")
            .select("id,business_id,category_id,name,description,price_kobo,image_path")
            .in("business_id", businessIds)
            .eq("is_available", true)
            .order("name")
            .limit(60),
          supabase.from("product_categories")
            .select("id,business_id,name")
            .in("business_id", businessIds)
            .eq("is_active", true)
            .order("sort_order"),
        ]);
        if (productResult.error) throw productResult.error;
        if (categoryResult.error) throw categoryResult.error;
        categories = (categoryResult.data ?? []).map(({ id, name }) => ({ id, name }));
        const categoryById = new Map<string, string>(categories.map((category): [string, string] => [category.id, category.name]));
        const businessNameById = new Map<string, string>((businessResult.data ?? []).map((business): [string, string] => [business.id, business.name]));
        products = (productResult.data ?? []).map((product) => ({
          ...product,
          category_name: product.category_id ? categoryById.get(product.category_id) ?? null : null,
          business_name: businessNameById.get(product.business_id) ?? "",
        })) as Product[];
      }
      setCatalog({
        campus: campusResult.data?.name ?? "Your campus",
        fullName: profileResult.data.full_name ?? "",
        roles: (rolesResult.data ?? []).map((item) => item.role),
        products,
        categories,
        businesses: businessIds.length,
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the campus marketplace.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useScreenLoad(loadCatalog);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (catalog?.products ?? []).filter((product) =>
      (!query || `${product.name} ${product.description ?? ""} ${product.business_name}`.toLocaleLowerCase().includes(query))
      && (selectedCategory === "All" || product.category_name === selectedCategory)
    );
  }, [catalog?.products, search, selectedCategory]);

  const firstName = catalog?.fullName.trim().split(/\s+/u)[0];
  const categoryNames = [...new Set((catalog?.categories ?? []).map((category) => category.name))];

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); void loadCatalog(); }}
          tintColor={colors.green}
        />
      }
    >
      <Image
        accessibilityLabel="UNIVERY"
        resizeMode="contain"
        source={require("../../../assets/univery-logo.png")}
        style={styles.brand}
      />
      <Text style={styles.eyebrow}>{firstName ? `WELCOME BACK, ${firstName.toUpperCase()}` : "YOUR CAMPUS MARKETPLACE"}</Text>
      <Text style={styles.title}>Find your campus favorites</Text>
      {catalog?.campus ? (
        <View style={styles.location}>
          <Text style={styles.locationLabel}>SHOPPING AROUND</Text>
          <Text numberOfLines={1} style={styles.locationName}>{catalog.campus}</Text>
        </View>
      ) : null}
      {catalog?.roles.length ? <Text style={styles.role}>Approved access: {catalog.roles.join(", ")}</Text> : null}

      {!catalog?.campus && !loading && !error ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Finish setting up your campus profile</Text>
          <Text style={styles.copy}>Complete the required campus and account details before browsing products.</Text>
          <Pressable onPress={() => router.push("/(app)/onboarding")} style={styles.setupButton}>
            <Text style={styles.setupButtonText}>Continue setup</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Search campus products"
            onChangeText={setSearch}
            placeholder="Search products"
            placeholderTextColor={colors.muted}
            style={styles.search}
            value={search}
          />
          {categoryNames.length ? (
            <ScrollView horizontal contentContainerStyle={styles.categoryList} showsHorizontalScrollIndicator={false}>
              {["All", ...categoryNames].map((category) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedCategory === category }}
                  key={category}
                  onPress={() => setSelectedCategory(category)}
                  style={[styles.categoryChip, selectedCategory === category && styles.categoryChipSelected]}
                >
                  <Text style={[styles.categoryText, selectedCategory === category && styles.categoryTextSelected]}>{category}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {loading ? (
            <View accessibilityLabel="Loading campus products" accessibilityRole="progressbar" style={styles.skeletonList}>
              {[0, 1, 2].map((item) => (
                <View key={item} style={styles.skeletonCard}>
                  <View style={styles.skeletonImage} />
                  <View style={styles.skeletonCopy}>
                    <View style={styles.skeletonLine} />
                    <View style={[styles.skeletonLine, styles.skeletonLineShort]} />
                    <View style={[styles.skeletonLine, styles.skeletonPrice]} />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => { setLoading(true); void loadCatalog(); }}>
                <Text style={styles.retry}>Try again</Text>
              </Pressable>
            </View>
          ) : null}
          {!loading && !error && visibleProducts.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{search ? "No matching products" : "No products available yet"}</Text>
              <Text style={styles.copy}>
                {search ? "Try another search." : selectedCategory !== "All" ? "Try another category." : `${catalog?.businesses ?? 0} open stores on this campus.`}
              </Text>
            </View>
          ) : null}
          {visibleProducts.map((product) => (
            <View key={product.id} style={styles.product}>
              <View style={styles.productMark}>
                {product.image_path && isSafeCloudinaryImageUrl(product.image_path) && !failedImages[product.id] ? (
                  <Image
                    accessibilityLabel={product.name}
                    onError={() => setFailedImages((current) => ({ ...current, [product.id]: true }))}
                    resizeMode="cover"
                    source={{ uri: product.image_path }}
                    style={styles.productPhoto}
                  />
                ) : <Text style={styles.productMarkText}>{product.name.slice(0, 1).toUpperCase()}</Text>}
              </View>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{product.name}</Text>
                <Text numberOfLines={1} style={styles.merchantName}>{product.business_name}</Text>
                {product.description ? <Text numberOfLines={2} style={styles.copy}>{product.description}</Text> : null}
                {product.category_name ? <Text style={styles.categoryName}>{product.category_name}</Text> : null}
                <Text style={styles.price}>{formatNaira(product.price_kobo)}</Text>
              </View>
            </View>
          ))}
        </>
      )}
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: 20, paddingTop: 22, paddingBottom: 34 },
  brand: { height: 38, width: 124 },
  eyebrow: { color: colors.muted, fontSize: 11, fontWeight: "800", letterSpacing: 1.3, marginTop: 22 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", letterSpacing: -0.8, lineHeight: 36, marginTop: 5, maxWidth: 330 },
  location: { alignSelf: "flex-start", backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 13, borderWidth: 1, marginTop: 15, paddingHorizontal: 13, paddingVertical: 9 },
  locationLabel: { color: colors.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  locationName: { color: colors.ink, fontSize: 12, fontWeight: "700", marginTop: 3, maxWidth: 280 },
  role: { color: colors.green, fontSize: 12, fontWeight: "700", marginTop: 8, textTransform: "capitalize" },
  search: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 14, borderWidth: 1, color: colors.ink, fontSize: 16, minHeight: 52, marginTop: 22, paddingHorizontal: 15 },
  categoryList: { gap: 8, paddingVertical: 14 },
  categoryChip: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 999, borderWidth: 1, justifyContent: "center", minHeight: 38, paddingHorizontal: 15 },
  categoryChipSelected: { backgroundColor: colors.lime, borderColor: colors.lime },
  categoryText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  categoryTextSelected: { color: colors.ink },
  skeletonList: { gap: 10, marginTop: 14 },
  skeletonCard: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 13, padding: 13 },
  skeletonImage: { backgroundColor: "#eeefe9", borderRadius: 13, height: 74, width: 74 },
  skeletonCopy: { flex: 1, gap: 8 },
  skeletonLine: { backgroundColor: "#eeefe9", borderRadius: 6, height: 10, width: "78%" },
  skeletonLineShort: { width: "52%" },
  skeletonPrice: { backgroundColor: "#e5eccf", marginTop: 2, width: "32%" },
  errorBox: { backgroundColor: "#fff1ee", borderRadius: 14, marginTop: 20, padding: 16 },
  errorText: { color: colors.danger, lineHeight: 21 },
  retry: { color: colors.green, fontWeight: "800", marginTop: 12 },
  empty: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 20 },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  setupButton: { alignItems: "center", backgroundColor: colors.lime, borderRadius: 13, marginTop: 16, minHeight: 46, justifyContent: "center" },
  setupButtonText: { color: colors.ink, fontWeight: "800" },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  product: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 18, borderWidth: 1, flexDirection: "row", gap: 13, marginTop: 12, padding: 13 },
  productMark: { alignItems: "center", backgroundColor: "#edf5e6", borderRadius: 14, height: 76, justifyContent: "center", overflow: "hidden", width: 76 },
  productPhoto: { height: "100%", width: "100%" },
  productMarkText: { color: colors.green, fontSize: 20, fontWeight: "800" },
  productInfo: { flex: 1 },
  productName: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  merchantName: { color: colors.muted, fontSize: 11, fontWeight: "700", marginTop: 3 },
  categoryName: { color: colors.muted, fontSize: 10, fontWeight: "700", marginTop: 4 },
  price: { color: colors.green, fontSize: 14, fontWeight: "800", marginTop: 6 },
});
