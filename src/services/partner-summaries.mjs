const COMMON_COUNTS = ['paid_orders_today', 'in_progress_orders', 'paid_completed_orders'];
const MERCHANT_COUNTS = ['awaiting_acceptance', 'total_products', 'published_products', 'available_units', 'low_stock_count'];
function integer(value) {
  if (!(typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value))) throw new Error('Summary data is invalid.');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) throw new Error('Summary values could not be displayed accurately.');
  return number;
}
export function normalizePartnerSummary(data, mode) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !['merchant', 'rider'].includes(mode)) throw new Error('Summary data is unavailable.');
  const result = { ...data };
  for (const key of COMMON_COUNTS) result[key] = integer(data[key]);
  if (data.reporting_timezone !== 'Africa/Lagos' || !Number.isFinite(Date.parse(data.generated_at)) || !Number.isFinite(Date.parse(data.period_end))) throw new Error('Summary reporting period is unavailable.');
  if (mode === 'merchant') {
    for (const key of [...MERCHANT_COUNTS, 'gross_sales_kobo', 'commission_kobo', 'net_sales_kobo']) result[key] = integer(data[key]);
    if (result.commission_kobo + result.net_sales_kobo !== result.gross_sales_kobo || result.published_products > result.total_products || result.low_stock_count > result.total_products) throw new Error('Summary totals could not be verified.');
    if (!Array.isArray(data.top_products) || data.top_products.length > 5 || !Array.isArray(data.low_stock) || data.low_stock.length > 10) throw new Error('Summary insights are unavailable.');
    result.top_products = data.top_products.map(row => ({ ...row, quantity: integer(row.quantity), revenue_kobo: integer(row.revenue_kobo) }));
    result.low_stock = data.low_stock.map(row => ({ ...row, on_hand: integer(row.on_hand), reserved: integer(row.reserved), available_units: integer(row.available_units) }));
  } else result.gross_delivery_fees_kobo = integer(data.gross_delivery_fees_kobo);
  return result;
}
export async function fetchPartnerOperationalSummary(client, mode, businessId = null) {
  if (!client?.rpc || !['merchant', 'rider'].includes(mode)) throw new Error('Summary service is unavailable.');
  if (mode === 'merchant' && (typeof businessId !== 'string' || !businessId.trim())) throw new Error('Choose a store to view its summary.');
  const name = mode === 'merchant' ? 'get_my_merchant_operational_summary' : 'get_my_rider_operational_summary';
  const { data, error } = await client.rpc(name, mode === 'merchant' ? { p_business_id: businessId } : {});
  if (error) throw new Error('Current totals could not be verified. Please retry.');
  if (mode === 'merchant' && data?.business_id !== businessId) throw new Error('Store summary context changed. Please retry.');
  return normalizePartnerSummary(data, mode);
}
