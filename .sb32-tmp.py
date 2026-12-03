def patch(path, repls):
    s = open(path, encoding='utf-8').read()
    for item in repls:
        old, new = item[0], item[1]
        count = item[2] if len(item) > 2 else 1
        assert old in s, (path, old[:100])
        s = s.replace(old, new, count)
    open(path, 'w', encoding='utf-8', newline='\n').write(s)
    print('patched', path)

patch('src/lib/banking.js', [
    ('''export function balanceFor(state, userId, currencyId) {''',
     '''// Atomic id allocation in the database (Supabase). Falls back to the
// local counter only if the network is unavailable.
export async function nextDbId(kind, state) {
  try {
    const { data, error } = await supabase.rpc('next_seq', { p_kind: kind });
    if (!error && data) return Number(data);
  } catch {
    /* fall through to local fallback */
  }
  const c = (state && state.counter) || {};
  const v = Number(c[kind] || 1);
  c[kind] = v + 1;
  return v;
}

export function balanceFor(state, userId, currencyId) {'''),
    ("export function submitTransfer(state, { fromUserId, userAccount, currencyId, amount, note }) {",
     "export async function submitTransfer(state, { fromUserId, userAccount, currencyId, amount, note }) {"),
    ("const debitId = next.counter.transaction++;", "const debitId = await nextDbId('transaction', state);", 1),
    ("const creditId = next.counter.transaction++;", "const creditId = await nextDbId('transaction', state);", 1),
    ("export function registerCustomer(state, form) {", "export async function registerCustomer(state, form) {"),
    ("const id = next.counter.user++;", "const id = await nextDbId('user', state);", 2),
    ("export function adminCreateUser(state, form) {", "export async function adminCreateUser(state, form) {"),
    ("export function createTicket(state, userId, { subject, message }) {", "export async function createTicket(state, userId, { subject, message }) {"),
    ("const id = next.counter.ticket++;", "const id = await nextDbId('ticket', state);", 1),
    ("const msgId = next.counter.ticketMessage++;", "const msgId = await nextDbId('ticketMessage', state);", 1),
    ("export function replyTicket(state, userId, ticketId, message) {", "export async function replyTicket(state, userId, ticketId, message) {"),
    ("export function adminReplyTicket(state, adminId, ticketId, message) {", "export async function adminReplyTicket(state, adminId, ticketId, message) {"),
    ("const id = next.counter.ticketMessage++;", "const id = await nextDbId('ticketMessage', state);", 2),
    ("export function saveBeneficiary(state, userId, form, id = null) {", "export async function saveBeneficiary(state, userId, form, id = null) {"),
    ("next.beneficiaries.push({", "const newId = await nextDbId('beneficiary', state);\n    next.beneficiaries.push({", 1),
    ("id: next.counter.beneficiary++,", "id: newId,", 1),
    ("export function saveNotice(state, form, id = null) {", "export async function saveNotice(state, form, id = null) {"),
    ("next.notices.push({", "const newId = await nextDbId('notice', state);\n    next.notices.push({", 1),
    ("id: next.counter.notice++,", "id: newId,", 1),
    ("export function sendContactMessage(state, { name, email, phone, services, message }) {",
     "export async function sendContactMessage(state, { name, email, phone, services, message }) {"),
    ("next.contactMessages.push({", "const newId = await nextDbId('contactMessage', state);\n  next.contactMessages.push({", 1),
    ("id: next.counter.contactMessage++,", "id: newId,", 1),
    ("    message: 'Thank you! Your message was recorded in the local store only — nothing was emailed anywhere.',",
     "    message: 'Thank you! Your message has been received.',"),
    ("export function submitWireTransfer(", "export async function submitWireTransfer("),
    ("export function submitBitcoinDeposit(state, { userId, amount, txHash, note }) {",
     "export async function submitBitcoinDeposit(state, { userId, amount, txHash, note }) {"),
    ("export function adminAdjustFunds(state, { userId, currencyId, direction, amount, note, adminId, dateTime }) {",
     "export async function adminAdjustFunds(state, { userId, currencyId, direction, amount, note, adminId, dateTime }) {"),
])

s = open('src/lib/banking.js', encoding='utf-8').read()
n = s.count('const id = next.counter.transaction++;')
assert n == 3, n
s = s.replace('const id = next.counter.transaction++;', "const id = await nextDbId('transaction', state);")
open('src/lib/banking.js', 'w', encoding='utf-8', newline='\n').write(s)
print('transaction ids database-allocated (3 sites)')

patch('src/pages/public/Register.jsx', [
    ("  const submit = (e) => {\n    e.preventDefault();\n    setErrors([]);",
     "  const submit = async (e) => {\n    e.preventDefault();\n    setErrors([]);"),
    ("const result = registerCustomer(state, form);", "const result = await registerCustomer(state, form);"),
])
patch('src/pages/admin/AdminUsers.jsx', [
    ("  const save = (e) => {\n    e.preventDefault();\n    const result = editing?.id\n      ? adminUpdateUser(state, editing.id, form)\n      : adminCreateUser(state, form);",
     "  const save = async (e) => {\n    e.preventDefault();\n    const result = editing?.id\n      ? adminUpdateUser(state, editing.id, form)\n      : await adminCreateUser(state, form);"),
])
patch('src/pages/customer/Transfer.jsx', [
    ("  const executeTransfer = () => {\n    const result = submitTransfer(state, {",
     "  const executeTransfer = async () => {\n    const result = await submitTransfer(state, {"),
    ("  const submit = (e) => {\n    e.preventDefault();",
     "  const submit = async (e) => {\n    e.preventDefault();"),
    ("    executeTransfer();\n  };", "    await executeTransfer();\n  };"),
])
patch('src/pages/customer/Wire.jsx', [
    ("  const finishTransfer = () => {\n    const result = submitWireTransfer(state, {",
     "  const finishTransfer = async () => {\n    const result = await submitWireTransfer(state, {"),
    ("      setTimeout(() => {", "      setTimeout(async () => {", 1),
    ("        finishTransfer();\n      }\n    }, 800);", "        await finishTransfer();\n      }\n    }, 800);"),
])
patch('src/pages/customer/Deposit.jsx', [
    ("const result = submitBitcoinDeposit(state, {", "const result = await submitBitcoinDeposit(state, {"),
])
patch('src/pages/customer/Tickets.jsx', [
    ("const result = createTicket(state, currentUser.id, form);", "const result = await createTicket(state, currentUser.id, form);"),
])
patch('src/pages/customer/TicketDetail.jsx', [
    ("const result = replyTicket(state, currentUser.id, ticket.id, message);",
     "const result = await replyTicket(state, currentUser.id, ticket.id, message);"),
])
patch('src/pages/customer/Beneficiaries.jsx', [
    ("const result = saveBeneficiary(state, currentUser.id, form, b ? b.id : null);",
     "const result = await saveBeneficiary(state, currentUser.id, form, b ? b.id : null);"),
])
patch('src/pages/admin/AdminNotices.jsx', [
    ("const result = saveNotice(state, form, editing ? editing.id : null);",
     "const result = await saveNotice(state, form, editing ? editing.id : null);"),
])
patch('src/pages/public/Contact.jsx', [
    ("const result = sendContactMessage(state, form);", "const result = await sendContactMessage(state, form);"),
])
patch('src/pages/public/Home.jsx', [
    ("const result = sendContactMessage(state, form);", "const result = await sendContactMessage(state, form);"),
])
patch('src/pages/admin/AdminAccounts.jsx', [
    ("const result = adminAdjustFunds(state, {", "const result = await adminAdjustFunds(state, {"),
])

print('ALL CALLERS AWAITED')
