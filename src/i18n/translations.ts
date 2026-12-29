import type { LanguageCode } from './languages'

function interpolate(text: string, vars?: Record<string, string | number | null | undefined>) {
  if (!vars || typeof text !== 'string') return text
  let out = text
  Object.keys(vars).forEach((name) => {
    out = out.replace(new RegExp(`\\{${name}\\}`, 'g'), String(vars[name] ?? ''))
  })
  return out
}

const HAUSA: Record<string, string> = {
  // Navigation sections
  'Overview': 'Taƙaitawa',
  'Group': 'Rukuni',
  'Shop': 'Shago',
  'Recycling flow': 'Tsarin sake sarrafawa',
  'Production flow': 'Tsarin samarwa',
  'Operations': 'Ayyuka',
  'Sales & stock': 'Tallace-tallace da kaya',
  'Finance': 'Kuɗaɗe',
  'People & payroll': "Ma'aikata da albashi",
  'Intelligence': 'Nazari da rahoto',
  'System': 'Saitin tsari',

  // Group sidebar
  'Factory stock': 'Kayan masana’anta',
  'Sales & balances': 'Tallace-tallace da basussuka',
  'Expenses & approvals': 'Kashe kuɗi da amincewa',
  'Payroll & attendance': 'Albashi da halarta',
  'Alerts': 'Sanarwa',
  'Reports': 'Rahotanni',
  'Factory orders': 'Odar masana’anta',
  'Staff & managers': "Ma'aikata da manajoji",

  // Recycling & production nav
  'Scrap buying': 'Sayan robobi (Scrap)',
  'Crushing': 'Niƙa',
  'Washing': 'Wankewa',
  'Second grade': 'Daraja ta biyu',
  'Re-crushing': 'Sake niƙa',
  'Recycling': 'Sake sarrafawa',
  'Recycle store': 'Dakin ajiyar robobi',
  'Recycling jobs': 'Ayyukan sake sarrafawa',
  'Pellet / raw sales': 'Tallan pellet / danye',
  'Material store': 'Dakin kayan aiki',
  'Store labels': 'Lakabin daki',
  'Buy additives': 'Sayan ƙari',
  'Production': 'Samarwa',
  'Damaged': 'Lalacewa',

  // Operations, sales, finance, people nav
  'Batches': 'Rukunin kaya (Batches)',
  'Security Post': 'Ofishin tsaro',
  'Customers': 'Abokan ciniki',
  'Inventory': 'Lissafin kaya',
  'Product pricing': 'Farashin kaya',
  'Sales & dispatch': 'Tallace-tallace da rarrabawa',
  'Payment requisition': 'Buƙatar kuɗi',
  'Payment vouchers': 'Takardun biyan kuɗi',
  'Processing money': 'Kuɗin aiki',
  'Expenses': 'Kuɗaɗen kashewa',
  'Bank accounts': 'Asusun banki',
  'Attendance': 'Halarta',
  'Staff': "Ma'aikata",
  'Operators': 'Masu aiki da injuna',
  'Payroll': 'Albashi',
  'Command centre': 'Cibiyar kulawa',
  'Machines & maintenance': 'Injuna da gyara',
  'Sales & margins': 'Tallace-tallace da riba',
  'Costs': 'Farashi',
  'Analytics': 'Nazari',
  'Announcements': 'Sanarwoyi',
  'Masters': 'Babban saiti',
  'Billing & invoices': 'Kuɗi da rasitoci',
  'Security': 'Tsaro',
  'Record sale': 'Yi talla',
  'Book': 'Littafi',

  // Header & shell
  'Group control': 'Kular rukuni',
  'Factory floor control': 'Kular masana’anta',
  'Factory Manager': 'Manajan masana’anta',
  'Switch factory': 'Canja masana’anta',
  'Select factory': 'Zaɓi masana’anta',
  'Sign out': 'Fita',
  'Enable alerts': 'Kunna sanarwa',
  'Install App': 'Saka manhaja',
  'Traceable batches': 'Rukunai masu bibiya',
  'Close menu': 'Rufe menu',
  'All sub-factories': 'Duk ƙananan masana’antu',
  'Batch-first operations · NGN · Africa/Lagos': 'Aikin bibiyar kaya · NGN · Afirka/Lagos',
  '{count} alert': 'Sanarwa {count}',
  '{count} alerts': 'Sanarwa {count}',

  // Security & Language page
  'Manage two-factor sign-in, password, active devices, and recent account activity.':
    'Sarrafa shigar matakai biyu, kalmar sirri, na’urori, da ayyukan asusu na baya-bayan nan.',
  'Language': 'Harshe',
  'Choose your preferred display language on this device.':
    'Zaɓi harshen da kake son ganin manhajar da shi a wannan na’ura.',
  'Display language': 'Harshen nunawa',
  'Language updated to {language}.': 'An canja harshe zuwa {language}.',

  // Common actions & statuses
  'Save': 'Ajiye',
  'Save changes': 'Ajiye canje-canje',
  'Cancel': 'Soke',
  'Close': 'Rufe',
  'Back': 'Koma baya',
  'Edit': 'Gyara',
  'Delete': 'Goge',
  'View': 'Duba',
  'Add': 'Ƙara',
  'Search': 'Nema',
  'Filter': 'Tace',
  'Return': 'Mayarwa',
  'Max': 'Ƙoli',
  'Full': 'Cikakke',
  'Pay': 'Biya',
  'Paid': 'An biya',
  'Unpaid': 'Ba a biya ba',
  'Partial': 'Rabi',
  'Total': 'Jimilla',
  'Date': 'Kwanan wata',
  'Customer': 'Abokin ciniki',
  'Product': 'Kaya',
  'Qty': 'Yawa',
  'Price': 'Farashi',
  'Stock': 'Kaya a store',
  'Loading…': 'Ana ɗauka…',
  'Saving…': 'Ana ajiyewa…',
  'Actions': 'Ayyuka',
  'Status': 'Matsayi',
  'Notes': 'Bayani',
  'Discount': 'Rangwame',
  'Subtotal': 'Ƙaramar jimilla',
  'Balance due': 'Ragowar bashi',
  'Record payment': 'Yi rikodin biya',
  'Record return': 'Yi rikodin mayarwa',
  'Open ledger': 'Buɗe littafin bashi',
  'Invoice': 'Rasiti (Invoice)',
  'Receipt': 'Takardar biya (Receipt)',
  'New sale': 'Sabon talla',

  // Sales & dispatch page
  'Sales, customer credit, invoices, and receipts.': 'Tallace-tallace, bashin abokan ciniki, rasitoci da takardun biya.',
  'Pellet & raw material invoices, customer credit, and receipts.': 'Rasitocin pellet da danyen kaya, bashin abokan ciniki da takardun biya.',
  'New pellet sale': 'Sabon tallan pellet',
  'Revenue': 'Kuɗin shiga',
  'Fully settled': 'An gama biya duka',
  'Still owed': 'Ragowar bashi',
  'Paid / invoice': 'An biya / rasiti',
  'All': 'Duka',
  'Sale': 'Talla',
  'Amount': 'Adadi',
  'Action': 'Aiki',
  'Due': 'Bashi',
  'Collect': 'Karɓi kuɗi',
  'Shop transfers': 'Juyawa zuwa shago',
  'Stock issued': 'Kayan da aka fitar',
  'Stock issue · not a sale': 'Fitar da kaya · ba talla ba ne',
  'Factory → shop': 'Masana’anta → shago',
  'Opening': 'Buɗewa',
  'Cash': 'Tsabar kuɗi',
  'Credit': 'Bashi',
  'Sales': 'Tallace-tallace',

  // Product pricing page
  'Create products, set average weight, and price per dozen when ready.':
    'Ƙirƙiri kaya, sa matsakaicin nauyi, da farashin kowace dozen idan an shirya.',
  'Add product': 'Ƙara kaya',
  'Edit product': 'Gyara kaya',
  'Products': 'Kaya',
  'Value': 'Daraja',
  'Avg weight': 'Matsakaicin nauyi',
  'Stock value': 'Darajar kaya',
  'Not set': 'Ba a saita ba',
  'Search product or code': 'Nemi kaya ko lamba',
  'Price per dozen': 'Farashin kowace dozen',
  'Update price': 'Sabunta farashi',
  'Save price': 'Ajiye farashi',
  'Save prices': 'Ajiye farashi',
  'No products yet.': 'Babu kaya tukuna.',
  'No products yet. Add your first product to get started.': 'Babu kaya tukuna. Ƙara kayanka na farko don farawa.',
  'Name': 'Suna',
  'Average weight (g)': 'Matsakaicin nauyi (g)',
  'You can view prices but need sales access to change them.':
    'Kana iya duba farashi amma kana buƙatar izinin talla don canja su.',

  // Processing stages list page
  'Process': 'Sarrafa',
  'Record {stage}': 'Yi rikodin {stage}',
  'Batch': 'Rukuni (Batch)',
  'Material': 'Kaya',
  'Color': 'Launi',
  'Available': 'Akwai',
  'Waiting for crushing': 'Jiran niƙa',
  'Waiting for washing': 'Jiran wankewa',
  'Waiting for re-crushing': 'Jiran sake niƙa',
  'Waiting for recycling': 'Jiran sake sarrafawa',

  // Sale detail page
  'Payments': 'Biyan kuɗi',
  'Goods': 'Kaya',
  'Returns': 'Mayarwa',
  'Opening balance': 'Ma’aunin buɗewa',
  'No payments yet.': 'Babu biyan kuɗi tukuna.',
  'Cash sale': 'Tallan tsabar kuɗi',
  'Credit sale': 'Tallan bashi',
  'Shop transfer': 'Juyawa zuwa shago',
  'Margin': 'Riba',
  'Balance': 'Bashi',
  'Edit sale': 'Gyara talla',
  'Take goods back': 'Karɓi kayan da aka dawo',
  'View shop': 'Duba shago',
}

const DICTIONARIES: Partial<Record<LanguageCode, Record<string, string>>> = {
  ha: HAUSA,
}

export function translate(
  language: LanguageCode,
  key: string,
  vars?: Record<string, string | number | null | undefined>,
): string {
  const dict = DICTIONARIES[language]
  const raw = (dict && Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key) || key
  return interpolate(raw, vars)
}
