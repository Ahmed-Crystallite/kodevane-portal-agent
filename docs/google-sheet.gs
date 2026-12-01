/**
 * Google Apps Script for the portal agent's sheet.
 * Paste into Extensions -> Apps Script of the Google Sheet, set the secret, then
 * Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * The agent POSTs { secret, runId, rows } and gets back { added, skipped }.
 */

// Set this in Project Settings -> Script properties as SHEET_WEBHOOK_SECRET (same value as the GitHub secret).
const SHEET_NAME = "Orders";
const HEADERS = ["PO", "Placed", "Customer", "SKU", "Qty", "Unit price", "Total", "Status", "Copied at (UTC)", "Run"];

function doPost(e) {
  const out = (obj) => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out({ error: "Bad JSON" });
  }
  const secret = PropertiesService.getScriptProperties().getProperty("SHEET_WEBHOOK_SECRET");
  if (!secret || body.secret !== secret) return out({ error: "Unauthorized" });
  if (!Array.isArray(body.rows) || body.rows.length > 500) return out({ error: "Bad rows" });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
    const last = sheet.getLastRow();
    const existing = new Set(last > 1 ? sheet.getRange(2, 1, last - 1, 1).getValues().map((r) => String(r[0])) : []);
    const now = new Date().toISOString().slice(0, 16).replace("T", " ");
    // Every field is checked, and text can never start a formula (=, +, -, @), even if the secret leaked.
    const text = (v, max) => {
      const s = String(v == null ? "" : v).slice(0, max);
      return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    };
    const valid = (o) =>
      o &&
      /^PO-\d{6}-\d{3}$/.test(o.po) &&
      /^[A-Z]{2}-\d{3}$/.test(o.sku) &&
      [o.qty, o.price, o.total].every((n) => typeof n === "number" && isFinite(n) && n >= 0 && n < 1e7);
    const fresh = body.rows
      .filter((o) => valid(o) && !existing.has(o.po))
      .map((o) => [o.po, text(o.placed, 20), text(o.customer, 80), o.sku, o.qty, o.price, o.total, text(o.status, 20), now, text(body.runId, 8)]);
    if (fresh.length) sheet.getRange(sheet.getLastRow() + 1, 1, fresh.length, HEADERS.length).setValues(fresh);
    return out({ added: fresh.length, skipped: body.rows.length - fresh.length });
  } finally {
    lock.releaseLock();
  }
}
