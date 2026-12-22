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
  console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
