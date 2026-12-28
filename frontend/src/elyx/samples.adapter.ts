import type { FormSelectOption, FormSelectProps } from '../components/ui/form-select'
import type { KpiStat } from '../components/ui/kpi-stat'
import { buildBarcodeLabels, type BarcodeLabel } from '../erp/products/barcodeLabels'
import type { ProductWithVariants, ReceiptSnapshot } from '../lib/api'
import type { AuthUser } from '../lib/auth'
import type { CatalogCategory, CatalogProductRecord } from '../lib/erp-api'
import type { ReportingMonthRow, ReportingSummary } from '../lib/reporting-api'
import type { CartItem } from '../pos/hooks/useCart'

export function cartItem({
  productName = 'ชาไทย',
  variantName = 'แก้วใหญ่',
  unitPriceSatang = 5500,
  quantity = 2,
}: {
  productName?: string
  variantName?: string
  unitPriceSatang?: number
  quantity?: number
} = {}): CartItem {
  const price = Math.max(0, Math.round(unitPriceSatang))
  const units = Math.max(1, Math.round(quantity))
  return { variantId: 'thai-tea-large', productName, variantName, sku: 'TEA-L', price, quantity: units, subtotal: price * units }
}

export function catalogCategory({
  description = 'สินค้าขายหน้าร้าน',
}: { description?: string } = {}, index = 0): CatalogCategory {
  const names = ['เครื่องดื่ม', 'ขนม', 'ของใช้']
  return { id: `sample-category-${index}`, name: names[index] ?? `หมวดหมู่ ${index + 1}`, description, parent_id: null, sort_order: index + 1 }
}

export function catalogProduct({
  name = 'ชาไทย',
  priceSatang = 5500,
  stock = 24,
  scenario = 'one-size',
}: {
  name?: string
  priceSatang?: number
  stock?: number
  scenario?: 'one-size' | 'two-sizes' | 'retail'
} = {}, index = 0): CatalogProductRecord & ProductWithVariants {
  const id = `sample-product-${index}`
  if (scenario === 'retail') {
    const items = [
      { name: 'Mae Suai Coffee', description: 'Medium roast, whole bean', category: 'Coffee', sizes: [
        ['250 g bag', 'MS-WB-250', '8851234500017', 23500, 32],
        ['500 g bag', 'MS-WB-500', '8851234500024', 44000, 7],
      ] },
      { name: 'Jasmine Green Tea', description: 'Loose leaf, Chiang Rai', category: 'Tea', sizes: [
        ['50 g pouch', 'JG-LF-050', '8851234500031', 9500, 8],
        ['100 g tin', 'JG-LF-100', '8851234500048', 18000, 0],
      ] },
    ] as const
    const item = items[index % items.length]
    const category = { ...catalogCategory({}, index), name: item.category }
    return {
      product: { id, name: item.name, description: item.description, category_id: category.id, image_url: null, is_active: true },
      category,
      variants: item.sizes.map(([name, sku, barcode, price, stockLevel]) => ({
        id: `${id}-${sku}`, product_id: id, sku, barcode, name, price, stockLevel,
        cost: Math.round(price * 0.55), is_active: true,
      })),
    }
  }
  const category = catalogCategory()
  const price = Math.max(0, Math.round(priceSatang))
  const variants = [{
    id: `${id}-regular`, product_id: id, sku: `SAMPLE-${index + 1}-R`, barcode: null,
    name: 'ปกติ', price, cost: Math.floor(price * 0.45), is_active: true, stockLevel: Math.max(0, Math.round(stock)),
  }]
  if (scenario === 'two-sizes') {
    variants.push({ ...variants[0], id: `${id}-large`, sku: `SAMPLE-${index + 1}-L`, name: 'แก้วใหญ่', price: price + 1500 })
  }
  return {
    product: { id, name, description: null, category_id: category.id, image_url: null, is_active: true },
    category,
    variants,
  }
}

export function receipt({
  storeName = 'OpenPOS Cafe',
  scenario = 'tea',
}: { storeName?: string; scenario?: 'tea' | 'discounted-pair' } = {}): ReceiptSnapshot {
  const pair = scenario === 'discounted-pair'
  const item = cartItem({ productName: 'Thai tea', variantName: 'Large', quantity: pair ? 2 : 1 })
  const discount = pair ? 1000 : 0
  const total = item.subtotal - discount
  return {
    store_name: storeName, paid_at: '2026-01-15T08:30:00Z', order_id: 'POS-0142',
    items: [{ name: `${item.productName} ${item.variantName}`, quantity: item.quantity, unit_price: item.price, subtotal: item.subtotal }],
    discount_amount: discount, total_amount: total, payment_method: 'cash', tendered_amount: total, change_due: 0,
  }
}

export function barcodeLabels({
  batch = 'coffee',
}: { batch?: 'coffee' | 'tea' | 'both' } = {}): BarcodeLabel[] {
  const products = [0, 1].map(index => catalogProduct({ scenario: 'retail' }, index))
  const selected = batch === 'both' ? products : [products[batch === 'coffee' ? 0 : 1]]
  return buildBarcodeLabels(products, new Set(selected.flatMap(p => p.variants.map(v => v.id))))
}

export function cashier({ name = 'Mali' }: { name?: string } = {}): AuthUser {
  return { id: 'cashier-1', email: 'cashier@example.com', role: 'cashier', name }
}

export function selectedVariants({ batch = 'none' }: { batch?: 'none' | 'coffee' } = {}): Set<string> {
  return new Set(batch === 'coffee' ? catalogProduct({ scenario: 'retail' }).variants.map(v => v.id) : [])
}

export function selectOptions({
  scenario = 'categories',
}: { scenario?: 'categories' | 'stock-status' } = {}): FormSelectOption[] {
  // Match Elyx's initial string for the required `value` prop as well as the app's filter key.
  const all = scenario === 'stock-status' ? 'All stock levels' : 'All categories'
  const option = scenario === 'stock-status' ? { value: 'low', label: 'Low stock' } : { value: 'drinks', label: 'Drinks' }
  return [{ value: 'Value', label: scenario === 'stock-status' ? 'In stock' : 'Snacks' }, { value: 'all', label: all }, option]
}

export function emptySelectOption({
  label = 'Choose an option',
}: { label?: string } = {}): NonNullable<FormSelectProps['emptyOption']> {
  return { label }
}

export function kpiDelta({
  label = '+12%',
  direction = 'up',
}: {
  label?: string
  direction?: 'up' | 'down' | 'flat'
} = {}): NonNullable<Parameters<typeof KpiStat>[0]['delta']> {
  return { label, direction }
}

export function reportingMonth({
  trend = 'growing',
}: { trend?: 'growing' | 'slowing' } = {}, index = 0): ReportingMonthRow {
  const date = new Date(Date.UTC(2026, 0 - index, 1))
  const orderCount = Math.max(20, 160 + (trend === 'growing' ? -24 : 12) * index)
  const averageOrderValue = 10500 + (index % 3) * 900
  const revenue = orderCount * averageOrderValue
  const costOfGoodsSold = Math.round(revenue * 0.46)
  return { month: date.toISOString().slice(0, 7), orderCount, averageOrderValue, revenue, costOfGoodsSold, grossProfit: revenue - costOfGoodsSold }
}

export function reportingSummary({
  scenario = 'growing',
}: { scenario?: 'growing' | 'slowing' | 'first-month' } = {}): ReportingSummary {
  const trend = scenario === 'slowing' ? 'slowing' : 'growing'
  const current = reportingMonth({ trend })
  const previous = scenario === 'first-month' ? null : reportingMonth({ trend }, 1)
  return { current, previous, rows: previous ? [current, previous] : [current] }
}
