# Documents archive (الأرشيف)

## Why
Offices keep deeds, IDs, invoices and signed contracts in WhatsApp and phone galleries. They want one place in
homeN to keep them, each one found from the record it belongs to. The project's file storage bucket is not set up
(it needs the Blaze plan), so the archive must work on Firestore alone.

## Approaches
1. **Firestore, split into parts (chosen).** File bytes in Firestore `Bytes` fields, about 900 KB per doc. Works on
   the free plan today, follows the existing `listingMedia` pattern, can move to Storage later.
2. Cloud Storage. The right home long-term, but it does not work until Blaze, like the functions.
3. Base64 data URLs in Firestore (as `listingPhotos`). This adds 33% size for nothing, since Firestore stores bytes natively.

The user picked documents linked to records over free folders.

## Design
- **Data.**
  - `companies/{cid}/docs/{id}` holds `{ name, kind, mime, size, parts, link: { type, id, label }, ready, createdAt, createdBy }`.
    - `kind` is one of contract, deed, id, invoice, photo or other.
    - `link.type` is one of contract, property or owner. Tenant documents go on their contract, since tenants have no page.
  - `companies/{cid}/docs/{id}/parts/{n}` holds `{ b: Bytes }`.
  - The upload writes the doc with `ready:false`, then each part, then flips `ready:true`. Only ready documents are listed.
- **Limits.**
  - PDF or image only, at most 10 MB, so at most 12 parts.
  - Images are re-encoded as JPEG in the browser (longest side 2000 px) before splitting.
- **Who.**
  - Admin and agent can read, upload and rename.
  - Only admin can delete. Deleting removes the parts, then the doc.
  - Rules check the types and sizes, and that a part's parent doc exists.
  - Owner and tenant portals never read `docs`.
- **UI.**
  - **«الأرشيف» (`/archive`) in the menu.** It lists every ready document with:
    - a search by name or record;
    - type chips;
    - a link to the record each document belongs to;
    - an upload button that first asks which record the document belongs to (contract, property or owner, picked from a list).
  - **A «المستندات» section on the contract page and the owner page, and in the property edit modal.** It lists that record's
    documents and has «إرفاق مستند», which links the document to the record automatically.
  - Opening a document joins its parts into a Blob and opens it in a new tab. «تنزيل» downloads it with its name.
  - On a phone, the file input accepts the camera.

## Out of scope
- Fixing the existing contract-file upload, which uses Storage.
- Expiry dates and expiry alerts.
- Moving files to Storage after Blaze.

## Left to the builder
Exact layout, which follows the current card styles, and the empty states.
