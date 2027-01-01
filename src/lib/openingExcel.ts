import type ExcelJS from 'exceljs'

export type OpeningMasterData = {
  organizationId: number
  name: string
  factoryType: string
  currency?: string
  stages: Array<{ code: string; label: string; locationCode: string; needsColor: boolean }>
  materials: Array<{ id: number; code: string; name: string; category?: string | null; uom?: string }>
  products: Array<{ id: number; code: string; name: string; uom?: string; unitsPerDozen?: number | string | null }>
  sortColors: Array<{ code: string; name: string; hex?: string | null }>
  customers: Array<{ id: number; code: string; name: string; distributorKind?: string | null }>
}

export type ParsedRawRow = {
  materialId: string
  stage: string
  sortColor: string
  qty: string
  costPerKg: string
  businessDate: string
  notes: string
}

export type ParsedFinishedRow = {
  productId: string
  dozen: string
  pcs: string
  costPerUnit: string
  businessDate: string
  notes: string
}

export type ParsedCustomerRow = {
  customerId: string
  receivableAmount: string
  advanceAmount: string
  businessDate: string
  notes: string
}

function norm(v: unknown) {
  return String(v ?? '').trim()
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'object') {
    if ('result' in value && value.result !== undefined) return cellText(value.result as ExcelJS.CellValue)
    if ('text' in value && typeof value.text === 'string') return value.text.trim()
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((r) => r.text).join('').trim()
    }
  }
  return String(value).trim()
}

function normalizeDateCell(raw: string, fallback: string): string {
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }
  return fallback
}

function matchByCodeOrName<T extends { code?: string | null; name?: string | null }>(
  query: string,
  list: T[],
): T | undefined {
  const q = query.trim().toLowerCase()
  if (!q) return undefined
  return (
    list.find((item) => String(item.code || '').toLowerCase() === q) ||
    list.find((item) => String(item.name || '').toLowerCase() === q) ||
    list.find((item) => String(item.name || '').toLowerCase().includes(q))
  )
}

function matchStage(query: string, stages: OpeningMasterData['stages'], fallback = 'RECYCLE'): string {
  const q = query.trim().toLowerCase()
  if (!q) return fallback
  const found =
    stages.find((s) => s.code.toLowerCase() === q) ||
    stages.find((s) => s.locationCode.toLowerCase() === q) ||
    stages.find((s) => s.label.toLowerCase().includes(q))
  if (found) return found.code
  if (q.includes('recycle') || q.includes('pellet')) return 'RECYCLE'
  if (q.includes('prod') || q.includes('material store') || q.includes('dry')) return 'DRY'
  if (q.includes('wash')) return 'WASH'
  if (q.includes('crush')) return 'CRUSH'
  if (q.includes('sort')) return 'SORT'
  if (q.includes('scrap') || q.includes('yard')) return 'SCRAP'
  return fallback
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }
  row.alignment = { vertical: 'middle', horizontal: 'left' }
  row.height = 24
}

export async function downloadOpeningWorkbookTemplate(
  masters: OpeningMasterData,
  cutoverDate: string,
) {
  const Excel = (await import('exceljs')).default
  const wb = new Excel.Workbook()
  wb.creator = 'Factory Manager'
  wb.created = new Date()

  const firstMat = masters.materials[0]?.name || 'PP'
  const firstColor = masters.sortColors[0]?.name || 'White'
  const firstProd = masters.products[0]?.name || 'Product'
  const firstCust = masters.customers[0]?.name || 'Customer'

  // Sheet 1: Raw Materials & Pellets
  const rawWs = wb.addWorksheet('Raw Materials')
  rawWs.columns = [
    { header: 'Material', key: 'material', width: 22 },
    { header: 'Stage / Store', key: 'stage', width: 24 },
    { header: 'Colour', key: 'color', width: 18 },
    { header: 'Quantity (kg)', key: 'qty', width: 16 },
    { header: 'Cost per kg', key: 'cost', width: 16 },
    { header: 'Opening Date', key: 'date', width: 16 },
    { header: 'Notes', key: 'notes', width: 28 },
  ]
  styleHeaderRow(rawWs.getRow(1))
  rawWs.addRow({
    material: firstMat,
    stage: 'RECYCLE',
    color: firstColor,
    qty: 1000,
    cost: 950,
    date: cutoverDate,
    notes: 'Example row — replace or add rows below',
  })
  rawWs.getRow(2).font = { italic: true, color: { argb: 'FF64748B' } }

  // Sheet 2: Finished Goods
  const fgWs = wb.addWorksheet('Finished Goods')
  fgWs.columns = [
    { header: 'Product', key: 'product', width: 26 },
    { header: 'Dozen', key: 'dozen', width: 14 },
    { header: 'Pieces', key: 'pcs', width: 14 },
    { header: 'Cost per piece', key: 'cost', width: 18 },
    { header: 'Opening Date', key: 'date', width: 16 },
    { header: 'Notes', key: 'notes', width: 28 },
  ]
  styleHeaderRow(fgWs.getRow(1))
  fgWs.addRow({
    product: firstProd,
    dozen: 20,
    pcs: 0,
    cost: 450,
    date: cutoverDate,
    notes: 'Example row — replace or add rows below',
  })
  fgWs.getRow(2).font = { italic: true, color: { argb: 'FF64748B' } }

  // Sheet 3: Customer Balances
  const custWs = wb.addWorksheet('Customer Balances')
  custWs.columns = [
    { header: 'Customer', key: 'customer', width: 28 },
    { header: 'Opening Debt (Receivable)', key: 'receivable', width: 26 },
    { header: 'Opening Advance (Prepaid)', key: 'advance', width: 26 },
    { header: 'Opening Date', key: 'date', width: 16 },
    { header: 'Notes', key: 'notes', width: 28 },
  ]
  styleHeaderRow(custWs.getRow(1))
  custWs.addRow({
    customer: firstCust,
    receivable: 250000,
    advance: 0,
    date: cutoverDate,
    notes: 'Example row — replace or add rows below',
  })
  custWs.getRow(2).font = { italic: true, color: { argb: 'FF64748B' } }

  // Sheet 4: Reference lists
  const refWs = wb.addWorksheet('Factory Lists')
  refWs.columns = [
    { header: 'Materials', key: 'mat', width: 24 },
    { header: 'Stage Codes', key: 'stage', width: 32 },
    { header: 'Colours', key: 'color', width: 20 },
    { header: 'Products', key: 'prod', width: 24 },
    { header: 'Customers', key: 'cust', width: 28 },
  ]
  styleHeaderRow(refWs.getRow(1))
  const maxRows = Math.max(
    masters.materials.length,
    masters.stages.length,
    masters.sortColors.length,
    masters.products.length,
    masters.customers.length,
    1,
  )
  for (let i = 0; i < maxRows; i += 1) {
    const m = masters.materials[i]
    const s = masters.stages[i]
    const c = masters.sortColors[i]
    const p = masters.products[i]
    const cu = masters.customers[i]
    refWs.addRow({
      mat: m ? `${m.name} (${m.code})` : '',
      stage: s ? `${s.code} — ${s.label}` : '',
      color: c ? `${c.name} (${c.code})` : '',
      prod: p ? `${p.name} (${p.code})` : '',
      cust: cu ? `${cu.name} (${cu.code})` : '',
    })
  }

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const safeName = masters.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  a.href = url
  a.download = `${safeName || 'factory'}-opening-template.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

function sheetToMatrix(ws: ExcelJS.Worksheet): string[][] {
  const rows: string[][] = []
  ws.eachRow((row) => {
    const vals: string[] = []
    const count = row.cellCount
    for (let c = 1; c <= count; c += 1) {
      vals.push(cellText(row.getCell(c).value))
    }
    if (vals.some(Boolean)) rows.push(vals)
  })
  return rows
}

function isHeaderOrExample(cols: string[], headerTokens: string[]): boolean {
  const joined = cols.join(' ').toLowerCase()
  const first = (cols[0] || '').toLowerCase()
  if (headerTokens.some((h) => first === h || joined.includes('opening date'))) return true
  if (cols.some((c) => c.toLowerCase().includes('example row'))) return true
  return false
}

export function mapRawGridRows(
  matrix: string[][],
  masters: OpeningMasterData,
  fallbackDate: string,
  defaultStage = 'RECYCLE',
): ParsedRawRow[] {
  const out: ParsedRawRow[] = []
  for (const cols of matrix) {
    if (isHeaderOrExample(cols, ['material'])) continue
    const [matQ = '', stageQ = defaultStage, colorQ = '', qtyQ = '', costQ = '', dateQ = '', notesQ = ''] = cols
    if (!norm(matQ) && !(Number(qtyQ) > 0)) continue
    const matMatch = matchByCodeOrName(matQ, masters.materials)
    const stageCode = matchStage(stageQ, masters.stages, defaultStage)
    const colorMatch = matchByCodeOrName(colorQ, masters.sortColors)
    out.push({
      materialId: matMatch ? String(matMatch.id) : '',
      stage: stageCode,
      sortColor: colorMatch ? colorMatch.code : '',
      qty: Number(qtyQ) > 0 ? String(Number(qtyQ)) : '',
      costPerKg: Number(costQ) > 0 ? String(Number(costQ)) : '',
      businessDate: normalizeDateCell(dateQ, fallbackDate),
      notes: notesQ || '',
    })
  }
  return out
}

export function mapFinishedGridRows(
  matrix: string[][],
  masters: OpeningMasterData,
  fallbackDate: string,
): ParsedFinishedRow[] {
  const out: ParsedFinishedRow[] = []
  for (const cols of matrix) {
    if (isHeaderOrExample(cols, ['product'])) continue
    const [prodQ = '', dzQ = '', pcsQ = '', costQ = '', dateQ = '', notesQ = ''] = cols
    if (!norm(prodQ) && !(Number(dzQ) > 0) && !(Number(pcsQ) > 0)) continue
    const prodMatch = matchByCodeOrName(prodQ, masters.products)
    out.push({
      productId: prodMatch ? String(prodMatch.id) : '',
      dozen: Number(dzQ) > 0 ? String(Number(dzQ)) : '',
      pcs: Number(pcsQ) > 0 ? String(Number(pcsQ)) : '',
      costPerUnit: Number(costQ) > 0 ? String(Number(costQ)) : '',
      businessDate: normalizeDateCell(dateQ, fallbackDate),
      notes: notesQ || '',
    })
  }
  return out
}

export function mapCustomerGridRows(
  matrix: string[][],
  masters: OpeningMasterData,
  fallbackDate: string,
): ParsedCustomerRow[] {
  const out: ParsedCustomerRow[] = []
  for (const cols of matrix) {
    if (isHeaderOrExample(cols, ['customer'])) continue
    const [custQ = '', recQ = '', advQ = '', dateQ = '', notesQ = ''] = cols
    if (!norm(custQ) && !(Number(recQ) > 0) && !(Number(advQ) > 0)) continue
    const custMatch = matchByCodeOrName(custQ, masters.customers)
    out.push({
      customerId: custMatch ? String(custMatch.id) : '',
      receivableAmount: Number(recQ) > 0 ? String(Number(recQ)) : '',
      advanceAmount: Number(advQ) > 0 ? String(Number(advQ)) : '',
      businessDate: normalizeDateCell(dateQ, fallbackDate),
      notes: notesQ || '',
    })
  }
  return out
}

export async function parseOpeningUploadFile(
  file: File,
  masters: OpeningMasterData,
  fallbackDate: string,
  activeTab: 'raw' | 'finished' | 'customers',
) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) {
    const text = await file.text()
    const matrix = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')).map((c) => c.trim()))
    return {
      raw: activeTab === 'raw' ? mapRawGridRows(matrix, masters, fallbackDate) : [],
      finished: activeTab === 'finished' ? mapFinishedGridRows(matrix, masters, fallbackDate) : [],
      customers: activeTab === 'customers' ? mapCustomerGridRows(matrix, masters, fallbackDate) : [],
    }
  }

  const Excel = (await import('exceljs')).default
  const wb = new Excel.Workbook()
  const buf = await file.arrayBuffer()
  await wb.xlsx.load(buf)

  const result = {
    raw: [] as ParsedRawRow[],
    finished: [] as ParsedFinishedRow[],
    customers: [] as ParsedCustomerRow[],
  }

  const dataSheets = wb.worksheets.filter(
    (ws) => !ws.name.toLowerCase().includes('reference') && !ws.name.toLowerCase().includes('factory list'),
  )

  for (const ws of dataSheets) {
    const sName = ws.name.toLowerCase()
    const matrix = sheetToMatrix(ws)
    if (!matrix.length) continue

    if (sName.includes('raw') || sName.includes('material') || sName.includes('pellet')) {
      result.raw.push(...mapRawGridRows(matrix, masters, fallbackDate))
    } else if (sName.includes('finished') || sName.includes('product')) {
      result.finished.push(...mapFinishedGridRows(matrix, masters, fallbackDate))
    } else if (sName.includes('customer') || sName.includes('balance')) {
      result.customers.push(...mapCustomerGridRows(matrix, masters, fallbackDate))
    } else if (dataSheets.length === 1) {
      // Single custom sheet — route to the active tab
      if (activeTab === 'raw') result.raw.push(...mapRawGridRows(matrix, masters, fallbackDate))
      else if (activeTab === 'finished') result.finished.push(...mapFinishedGridRows(matrix, masters, fallbackDate))
      else result.customers.push(...mapCustomerGridRows(matrix, masters, fallbackDate))
    }
  }

  return result
}
