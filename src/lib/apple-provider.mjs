/** Read only the client-visible Apple provider flag. Never store or request an OAuth secret. */
export async function readAppleAvailability(projectUrl, publicKey, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function" || !projectUrl?.startsWith("https://") || !publicKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetchImpl(new URL("/auth/v1/settings", projectUrl), {
      headers: { apikey: publicKey }, credentials: "omit", cache: "no-store", signal: controller.signal
    });
    if (!response.ok) return null;
    const value = (await response.json())?.external?.apple;
    return typeof value === "boolean" ? value : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
