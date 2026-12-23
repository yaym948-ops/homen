// Security rules checks against the local emulators (run by .github/workflows/ci.yml):
//   npx firebase emulators:exec --project demo-homen --only auth,firestore "node scripts/rules-check.cjs"
// Signs in as an office agent and sends real requests, so a rule that is too loose or too tight fails here.
const admin = require(require("node:path").join(__dirname, "../functions/node_modules/firebase-admin"));
admin.initializeApp({ projectId: "demo-homen" });
const db = admin.firestore();
const P = "demo-homen", FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`;
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = got === want; pass ? ok++ : bad++; console.log(`${pass ? "PASS" : "FAIL"} ${name}: ${got} (want ${want})`); };
(async () => {
  const email = `rules${Date.now()}@t.sa`;
  const u = await admin.auth().createUser({ email, password: "pass1234" });
  await db.doc("companies/rulesco").set({ name: "اختبار" });
  await db.doc(`users/${u.uid}`).set({ companyId: "rulesco", role: "agent", name: "موظف" });
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "pass1234", returnSecureToken: true }) });
  const tok = (await r.json()).idToken;
  const H = { authorization: `Bearer ${tok}`, "content-type": "application/json" };
  const base = { createdBy: { stringValue: u.uid }, status: { stringValue: "active" }, totalAmount: { integerValue: "100000" }, frequency: { integerValue: "12" }, startDate: { stringValue: "2026-01-01" }, endDate: { stringValue: "2027-01-01" } };
  const run = Date.now().toString(36);
  const create = (id, extra) => (id = `${id}-${run}`, fetch(`${FS}/companies/rulesco/contracts?documentId=${id}`, { method: "POST", headers: H, body: JSON.stringify({ fields: { ...base, ...extra } }) }).then((x) => x.status));
  const patch = (id, fields) => (id = `${id}-${run}`, fetch(`${FS}/companies/rulesco/contracts/${id}?${Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&")}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields }) }).then((x) => x.status));
  check("create without file", await create("c1", {}), 200);
  check("create with https file", await create("c2", { fileUrl: { stringValue: "https://firebasestorage.googleapis.com/v0/b/x/o/c.pdf?alt=media" } }), 200);
  check("create with javascript: file", await create("c3", { fileUrl: { stringValue: "javascript:alert(document.cookie)" } }), 403);
  check("update to https file", await patch("c1", { fileUrl: { stringValue: "https://firebasestorage.googleapis.com/v0/b/x/o/d.pdf" } }), 200);
  check("update to javascript: file", await patch("c1", { fileUrl: { stringValue: "javascript:alert(1)" } }), 403);
  check("update to data: file", await patch("c1", { fileUrl: { stringValue: "data:text/html,<script>1</script>" } }), 403);
  // An old contract holding an odd value can still change status (the check runs only when the link changes).
  await db.doc(`companies/rulesco/contracts/old-${run}`).set({ ...Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v.stringValue ?? Number(v.integerValue)])), fileUrl: "" });
  check("legacy contract status change", await patch("old", { status: { stringValue: "ended" } }), 200);

  // The documents archive: not ready first, then byte parts (900 KB max), then ready; only admins delete.
  const D = `${FS}/companies/rulesco/docs`;
  const meta = (o = {}) => ({ name: { stringValue: "صك" }, kind: { stringValue: "deed" }, mime: { stringValue: "application/pdf" }, size: { integerValue: "10" }, parts: { integerValue: "1" },
    link: { mapValue: { fields: { type: { stringValue: "property" }, id: { stringValue: "p1" }, label: { stringValue: "فيلا" } } } },
    ready: { booleanValue: false }, createdAt: { integerValue: "1" }, createdBy: { stringValue: u.uid }, ...o });
  const mk = (id, fields) => fetch(`${D}?documentId=${id}-${run}`, { method: "POST", headers: H, body: JSON.stringify({ fields }) }).then((x) => x.status);
  const part = (id, n, bytes) => fetch(`${D}/${id}-${run}/parts?documentId=${n}`, { method: "POST", headers: H, body: JSON.stringify({ fields: { b: { bytesValue: Buffer.alloc(bytes).toString("base64") } } }) }).then((x) => x.status);
  const dpatch = (id, fields) => fetch(`${D}/${id}-${run}?${Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&")}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields }) }).then((x) => x.status);
  check("doc: create not ready", await mk("d1", meta()), 200);
  check("doc: create already ready", await mk("d2", meta({ ready: { booleanValue: true } })), 403);
  check("doc: create a .docx", await mk("d3", meta({ mime: { stringValue: "application/msword" } })), 403);
  check("doc: create over 10 MB", await mk("d4", meta({ size: { integerValue: "10485761" } })), 403);
  check("doc: create for someone else", await mk("d5", meta({ createdBy: { stringValue: "other" } })), 403);
  check("doc: part of 900 KB", await part("d1", "0", 900000), 200);
  check("doc: part over 900 KB", await part("d1", "1", 900001), 403);
  check("doc: part number 12", await part("d1", "12", 10), 403);
  check("doc: part of a missing doc", await part("nope", "0", 10), 403);
  check("doc: flip ready", await dpatch("d1", { ready: { booleanValue: true } }), 200);
  check("doc: part after ready", await part("d1", "1", 10), 403);
  check("doc: agent rename", await dpatch("d1", { name: { stringValue: "صك الأرض" } }), 200);
  check("doc: agent changes size", await dpatch("d1", { size: { integerValue: "5" } }), 403);
  check("doc: agent delete", await fetch(`${D}/d1-${run}`, { method: "DELETE", headers: H }).then((x) => x.status), 403);
  // Investor figures on a sale listing: whole halalas, income above zero, occupancy 0–100, no other keys.
  const L = `${FS}/companies/rulesco/listings`;
  const listing = (inv) => ({ deal: { stringValue: "sale" }, status: { stringValue: "active" }, price: { integerValue: "300000000" }, city: { stringValue: "الرياض" }, district: { stringValue: "النرجس" },
    ...(inv ? { invest: { mapValue: { fields: Object.fromEntries(Object.entries(inv).map(([k, v]) => [k, Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }])) } } } : {}) });
  const lmk = (id, inv) => fetch(`${L}?documentId=${id}-${run}`, { method: "POST", headers: H, body: JSON.stringify({ fields: listing(inv) }) }).then((x) => x.status);
  check("listing: with investor figures", await lmk("l1", { income: 24600000, expenses: 3000000, occupancyPct: 96, units: 12 }), 200);
  check("listing: without investor figures", await lmk("l2", null), 200);
  check("listing: zero income", await lmk("l3", { income: 0 }), 403);
  check("listing: occupancy over 100", await lmk("l4", { income: 100, occupancyPct: 120 }), 403);
  check("listing: negative expenses", await lmk("l5", { income: 100, expenses: -5 }), 403);
  check("listing: fractional income", await lmk("l6", { income: 100.5 }), 403);
  check("listing: unknown figure", await lmk("l7", { income: 100, tenants: 3 }), 403);
  // Ejar fields: an owner's ID is 10 digits (or empty), a property's deed number digits only (or empty).
  const mkIn = (col, id, fields) => fetch(`${FS}/companies/rulesco/${col}?documentId=${id}-${run}`, { method: "POST", headers: H, body: JSON.stringify({ fields }) }).then((x) => x.status);
  const owner = (nid) => ({ name: { stringValue: "مالك" }, phone: { stringValue: "966500000000" }, ...(nid === undefined ? {} : { nationalId: { stringValue: nid } }) });
  check("owner: ID of 10 digits", await mkIn("owners", "o1", owner("1098765432")), 200);
  check("owner: empty ID", await mkIn("owners", "o2", owner("")), 200);
  check("owner: ID with letters", await mkIn("owners", "o3", owner("10987A5432")), 403);
  check("owner: ID too short", await mkIn("owners", "o4", owner("12345")), 403);
  const prop = (deed) => ({ name: { stringValue: "عمارة" }, ...(deed === undefined ? {} : { deedNumber: { stringValue: deed } }) });
  check("property: deed digits", await mkIn("properties", "p1", prop("310112045678")), 200);
  check("property: no deed", await mkIn("properties", "p2", prop(undefined)), 200);
  check("property: deed with text", await mkIn("properties", "p3", prop("صك 3101")), 403);
  const addr = (v) => ({ name: { stringValue: "عمارة" }, shortAddress: { stringValue: v } });
  check("property: short address", await mkIn("properties", "p4", addr("RRRD2929")), 200);
  check("property: empty short address", await mkIn("properties", "p5", addr("")), 200);
  check("property: bad short address", await mkIn("properties", "p6", addr("RRR29290")), 403);
  // The owner's link copy may carry the smart report's notes: at most six, each a tone and a short text.
  const portal = (notes) => ({ fields: { cid: { stringValue: "rulesco" }, ownerId: { stringValue: "o1" }, ownerName: { stringValue: "مالك" },
    office: { mapValue: { fields: { name: { stringValue: "مكتب" } } } }, feePct: { integerValue: "10" }, vatPct: { integerValue: "15" },
    properties: { arrayValue: {} }, months: { arrayValue: { values: [{ mapValue: { fields: { ym: { stringValue: "2026-12" } } } }] } },
    balance: { integerValue: "0" }, updatedAt: { integerValue: "1" },
    ...(notes ? { notes: { arrayValue: { values: notes.map((t) => ({ mapValue: { fields: { tone: { stringValue: "info" }, text: { stringValue: t } } } })) } } } : {}) } });
  const ptok = (n) => `${run}${n}`.padEnd(24, "x").slice(0, 24);
  const pmk = (n, notes) => fetch(`${FS}/ownerPortals?documentId=${ptok(n)}`, { method: "POST", headers: H, body: JSON.stringify(portal(notes)) }).then((x) => x.status);
  check("owner link: without notes", await pmk("a", null), 200);
  check("owner link: with notes", await pmk("b", ["الإشغال 90%."]), 200);
  check("owner link: seven notes", await pmk("c", ["1", "2", "3", "4", "5", "6", "7"]), 403);
  console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
