import { APP_LOGO_SRC } from '@/components/BrandMark'
import { mediaUrl } from '@/lib/maintenanceForm'

export type InvoiceImageLine = {
  goods: string
  subtext?: string | null
  qty: string
  unitPrice: string
  lineTotal: string
}

export type InvoiceImagePayment = {
  when: string
  how: string
  reference: string
  amount: string
}

export type InvoiceImagePayload = {
  kind: 'invoice' | 'receipt'
  factoryName: string
  factoryMeta: string
  logoSrc?: string | null
  saleNumber: string
  dateLabel: string
  statusLine: string
  customerName: string
  customerDetails: string[]
  recordedBy: string
  priceColHeader: string
  lines: InvoiceImageLine[]
  payments: InvoiceImagePayment[]
  focusedPayment?: boolean
  subtotalLabel?: string
  discountLabel?: string
  totalLabel: string
  paidLabel: string
  balanceDueLabel: string
  isBalanceDue: boolean
  returnsNote?: string | null
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const out: string[] = []
  let cur = words[0]
  for (let i = 1; i < words.length; i++) {
    const next = `${cur} ${words[i]}`
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next
    } else {
      out.push(cur)
      cur = words[i]
    }
  }
  out.push(cur)
  return out
}

export async function downloadSaleDocumentImage(payload: InvoiceImagePayload) {
  const W = 1200
  const PAD = 64
  const INNER_W = W - PAD * 2
  const fontFamily =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  const monoFamily =
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

  // Pre-measure height so canvas fits cleanly with generous bottom padding
  const probeCanvas = document.createElement('canvas')
  probeCanvas.width = W
  probeCanvas.height = 100
  const pctx = probeCanvas.getContext('2d')
  if (!pctx) throw new Error('Canvas 2D is not supported in this browser.')

  pctx.font = `400 20px ${fontFamily}`
  const leftMetaLines = payload.customerDetails.flatMap((d) =>
    wrapLines(pctx, d, INNER_W * 0.48),
  )
  const metaHeight = Math.max(leftMetaLines.length * 28 + 70, 120)

  const rowHeights: number[] = []
  if (payload.kind === 'invoice') {
    for (const l of payload.lines) {
      pctx.font = `500 21px ${fontFamily}`
      const gLines = wrapLines(pctx, l.goods, 460)
      const h = Math.max(54, gLines.length * 28 + (l.subtext ? 24 : 0) + 24)
      rowHeights.push(h)
    }
  } else {
    for (const _p of payload.payments) {
      rowHeights.push(54)
    }
    if (!payload.payments.length) rowHeights.push(54)
  }

  const headerH = 120
  const tableHeaderH = 48
  const rowsH = rowHeights.reduce((s, h) => s + h, 0)
  const totalsCount = payload.kind === 'invoice' ? 5 : 3
  const totalsH = totalsCount * 36 + 30
  const returnsH = payload.returnsNote ? 42 : 0
  const footerH = 175
  const totalH = Math.max(
    900,
    PAD + headerH + 36 + metaHeight + 48 + tableHeaderH + rowsH + 36 + totalsH + returnsH + footerH + PAD,
  )

  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = totalH * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not initialize image canvas.')
  ctx.scale(scale, scale)

  // Background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, totalH)

  // Load logo
  const resolvedLogo = payload.logoSrc
    ? payload.logoSrc.startsWith('/uploads/') ||
      payload.logoSrc.startsWith('http') ||
      payload.logoSrc.startsWith('data:') ||
      payload.logoSrc.startsWith('blob:')
      ? mediaUrl(payload.logoSrc)
      : payload.logoSrc
    : APP_LOGO_SRC
  const logoImg =
    (await loadImage(resolvedLogo)) || (await loadImage(APP_LOGO_SRC))

  let y = PAD

  // Brand + Header
  if (logoImg) {
    ctx.drawImage(logoImg, PAD, y, 76, 76)
  }
  const brandX = PAD + (logoImg ? 96 : 0)
  ctx.fillStyle = '#18181b'
  ctx.font = `600 28px ${fontFamily}`
  const factoryLines = wrapLines(ctx, payload.factoryName, INNER_W * 0.52)
  factoryLines.forEach((line, idx) => {
    ctx.fillText(line, brandX, y + 32 + idx * 34)
  })
  ctx.fillStyle = '#52525b'
  ctx.font = `400 19px ${fontFamily}`
  ctx.fillText(payload.factoryMeta, brandX, y + 32 + factoryLines.length * 34)

  // Right header
  ctx.textAlign = 'right'
  ctx.fillStyle = '#71717a'
  ctx.font = `600 16px ${fontFamily}`
  ctx.fillText(
    payload.kind === 'invoice' ? 'INVOICE' : 'PAYMENT RECEIPT',
    W - PAD,
    y + 20,
  )
  ctx.fillStyle = '#18181b'
  ctx.font = `700 26px ${monoFamily}`
  ctx.fillText(payload.saleNumber, W - PAD, y + 54)
  ctx.fillStyle = '#3f3f46'
  ctx.font = `400 20px ${fontFamily}`
  ctx.fillText(payload.dateLabel, W - PAD, y + 84)
  ctx.fillStyle = '#18181b'
  ctx.font = `600 20px ${fontFamily}`
  ctx.fillText(payload.statusLine, W - PAD, y + 114)
  ctx.textAlign = 'left'

  y += headerH + 18
  ctx.strokeStyle = '#d4d4d8'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(PAD, y)
  ctx.lineTo(W - PAD, y)
  ctx.stroke()

  // Bill To + Invoice meta
  y += 38
  const col2X = PAD + INNER_W * 0.52

  ctx.fillStyle = '#71717a'
  ctx.font = `600 15px ${fontFamily}`
  ctx.fillText('BILL TO', PAD, y)
  ctx.fillText(payload.kind === 'invoice' ? 'INVOICE' : 'RECEIPT', col2X, y)

  y += 28
  ctx.fillStyle = '#18181b'
  ctx.font = `600 22px ${fontFamily}`
  ctx.fillText(payload.customerName, PAD, y)

  ctx.fillStyle = '#27272a'
  ctx.font = `400 20px ${fontFamily}`
  ctx.fillText(`Date: ${payload.dateLabel}`, col2X, y)
  ctx.fillText(`Recorded by: ${payload.recordedBy}`, col2X, y + 28)

  let leftY = y + 30
  ctx.fillStyle = '#3f3f46'
  ctx.font = `400 19px ${fontFamily}`
  for (const detail of payload.customerDetails) {
    const wrapped = wrapLines(ctx, detail, INNER_W * 0.46)
    for (const wline of wrapped) {
      ctx.fillText(wline, PAD, leftY)
      leftY += 27
    }
  }

  y = Math.max(leftY + 12, y + 84) + 26

  // Table
  if (payload.kind === 'invoice') {
    const colIdx = PAD
    const colGoods = PAD + 52
    const colQty = PAD + 660
    const colPrice = PAD + 855
    const colAmt = W - PAD

    ctx.strokeStyle = '#d4d4d8'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(PAD, y)
    ctx.lineTo(W - PAD, y)
    ctx.moveTo(PAD, y + tableHeaderH)
    ctx.lineTo(W - PAD, y + tableHeaderH)
    ctx.stroke()

    ctx.fillStyle = '#71717a'
    ctx.font = `600 15px ${fontFamily}`
    ctx.fillText('#', colIdx, y + 30)
    ctx.fillText('GOODS', colGoods, y + 30)
    ctx.textAlign = 'right'
    ctx.fillText('QTY', colQty, y + 30)
    ctx.fillText(payload.priceColHeader.toUpperCase(), colPrice, y + 30)
    ctx.fillText('AMOUNT', colAmt, y + 30)
    ctx.textAlign = 'left'

    y += tableHeaderH

    payload.lines.forEach((line, index) => {
      const rh = rowHeights[index] || 54
      ctx.fillStyle = '#71717a'
      ctx.font = `400 20px ${fontFamily}`
      ctx.fillText(String(index + 1), colIdx, y + 34)

      ctx.fillStyle = '#18181b'
      ctx.font = `500 21px ${fontFamily}`
      const gLines = wrapLines(ctx, line.goods, 460)
      gLines.forEach((gl, gi) => {
        ctx.fillText(gl, colGoods, y + 34 + gi * 27)
      })
      if (line.subtext) {
        ctx.fillStyle = '#52525b'
        ctx.font = `400 16px ${fontFamily}`
        ctx.fillText(line.subtext, colGoods, y + 34 + gLines.length * 27)
      }

      ctx.textAlign = 'right'
      ctx.fillStyle = '#18181b'
      ctx.font = `400 20px ${fontFamily}`
      ctx.fillText(line.qty, colQty, y + 34)
      ctx.fillText(line.unitPrice, colPrice, y + 34)
      ctx.font = `600 21px ${fontFamily}`
      ctx.fillText(line.lineTotal, colAmt, y + 34)
      ctx.textAlign = 'left'

      y += rh
      ctx.strokeStyle = '#e4e4e7'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD, y)
      ctx.lineTo(W - PAD, y)
      ctx.stroke()
    })
  } else {
    ctx.fillStyle = '#71717a'
    ctx.font = `600 15px ${fontFamily}`
    ctx.fillText(
      payload.focusedPayment ? 'THIS PAYMENT' : 'PAYMENTS RECEIVED',
      PAD,
      y,
    )
    y += 18
    if (!payload.payments.length) {
      ctx.fillStyle = '#3f3f46'
      ctx.font = `400 20px ${fontFamily}`
      ctx.fillText('No payments recorded on this sale yet.', PAD, y + 32)
      y += 54
    } else {
      const colWhen = PAD
      const colHow = PAD + 310
      const colRef = PAD + 550
      const colAmt = W - PAD

      ctx.strokeStyle = '#d4d4d8'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(PAD, y)
      ctx.lineTo(W - PAD, y)
      ctx.moveTo(PAD, y + tableHeaderH)
      ctx.lineTo(W - PAD, y + tableHeaderH)
      ctx.stroke()

      ctx.fillStyle = '#71717a'
      ctx.font = `600 15px ${fontFamily}`
      ctx.fillText('WHEN', colWhen, y + 30)
      ctx.fillText('HOW', colHow, y + 30)
      ctx.fillText('REFERENCE', colRef, y + 30)
      ctx.textAlign = 'right'
      ctx.fillText('AMOUNT', colAmt, y + 30)
      ctx.textAlign = 'left'

      y += tableHeaderH
      for (const row of payload.payments) {
        ctx.fillStyle = '#18181b'
        ctx.font = `400 20px ${fontFamily}`
        ctx.fillText(row.when, colWhen, y + 34)
        ctx.fillText(row.how, colHow, y + 34)
        ctx.font = `400 18px ${monoFamily}`
        ctx.fillText(row.reference, colRef, y + 34)
        ctx.textAlign = 'right'
        ctx.font = `600 20px ${fontFamily}`
        ctx.fillText(row.amount, colAmt, y + 34)
        ctx.textAlign = 'left'
        y += 54
        ctx.strokeStyle = '#e4e4e7'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(PAD, y)
        ctx.lineTo(W - PAD, y)
        ctx.stroke()
      }
    }
  }

  // Totals right-aligned
  y += 38
  const sumLeft = W - PAD - 420
  const drawSumRow = (
    label: string,
    value: string,
    strong?: boolean,
    color = '#18181b',
  ) => {
    ctx.fillStyle = '#52525b'
    ctx.font = `400 20px ${fontFamily}`
    ctx.fillText(label, sumLeft, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = color
    ctx.font = `${strong ? '700' : '500'} 21px ${fontFamily}`
    ctx.fillText(value, W - PAD, y)
    ctx.textAlign = 'left'
    y += 34
  }

  if (payload.kind === 'invoice') {
    drawSumRow('Goods value', payload.subtotalLabel || '₦0')
    drawSumRow('Discount', payload.discountLabel || '− ₦0')
  }
  drawSumRow('Invoice total', payload.totalLabel, true)
  drawSumRow('Amount received', payload.paidLabel)
  drawSumRow(
    'Balance due',
    payload.balanceDueLabel,
    true,
    payload.isBalanceDue ? '#b91c1c' : '#115e59',
  )

  if (payload.returnsNote) {
    y += 14
    ctx.fillStyle = '#52525b'
    ctx.font = `400 17px ${fontFamily}`
    ctx.fillText(payload.returnsNote, PAD, y)
    y += 24
  }

  // Signature lines
  y += 56
  const sigW = (INNER_W - 60) / 2
  const sig2X = PAD + sigW + 60
  ctx.strokeStyle = '#a1a1aa'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(PAD, y)
  ctx.lineTo(PAD + sigW, y)
  ctx.moveTo(sig2X, y)
  ctx.lineTo(sig2X + sigW, y)
  ctx.stroke()

  y += 26
  ctx.fillStyle = '#3f3f46'
  ctx.font = `400 19px ${fontFamily}`
  ctx.fillText('Received by / cashier', PAD, y)
  ctx.fillText('Customer / driver', sig2X, y)

  y += 48
  ctx.fillStyle = '#71717a'
  ctx.font = `400 16px ${fontFamily}`
  ctx.fillText(
    'Please check quantity and condition. Balance on credit sales is due per the terms above.',
    PAD,
    y,
  )

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('Could not export invoice image.')

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${payload.kind === 'invoice' ? 'Invoice' : 'Receipt'}-${payload.saleNumber}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
