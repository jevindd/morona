/* Morona survey — connections (static hosting, no server needed).
 *  - Survey answers + start/drop-off events → Google Sheet (Apps Script web app). Anonymous: no name, email, phone or IP.
 *  - Early-access contact (only if the visitor chooses) → HubSpot form "Survey – Early access". No HubSpot tracking cookie
 *    is sent, and nothing from the survey goes with it.
 * Fill in the three values below; everything else stays as it is. */
(() => {
  const SHEET_URL = "PASTE_GOOGLE_APPS_SCRIPT_WEB_APP_URL";          // ends with /exec
  const HUBSPOT_PORTAL_ID = "PASTE_HUBSPOT_PORTAL_ID";               // the number in the form editor link
  const HUBSPOT_FORM_ID = "PASTE_HUBSPOT_FORM_ID";                   // the id after /editor/ or /new-editor/
  const HUBSPOT_HOST = "https://api-eu1.hsforms.com";                // EU data centre account (app-eu1.hubspot.com)

  const ready = v => v && !v.startsWith("PASTE_");
  const timeout = ms => (typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
  // the interaction log and partial answers are not needed for analysis: never send them
  const slim = payload => { const p = { ...payload }; delete p.interaction_log; delete p.partial_answers; return p; };

  async function toSheet(payload) {
    if (!ready(SHEET_URL)) throw new Error("Survey sheet not connected");
    // text/plain keeps this a simple cross-origin request (no preflight), which Apps Script web apps accept
    const response = await fetch(SHEET_URL, { method: "POST", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify(slim(payload)), redirect: "follow", signal: timeout(20000) });
    if (!response.ok) throw new Error(`Sheet returned ${response.status}`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || "Sheet rejected the answers");
    return true;
  }

  window.moronaSurveySubmit = payload => toSheet(payload);
  window.moronaDropoff = payload => {
    if (payload && payload.record_type === "dropoff" && navigator.sendBeacon && ready(SHEET_URL)) {
      // the visitor is leaving: a beacon survives the page closing
      return navigator.sendBeacon(SHEET_URL, new Blob([JSON.stringify(slim(payload))], { type: "text/plain;charset=utf-8" }));
    }
    return toSheet(payload);
  };
  window.moronaEarlyAccess = async payload => {
    if (!ready(HUBSPOT_PORTAL_ID) || !ready(HUBSPOT_FORM_ID)) throw new Error("Early access not connected");
    const field = payload.contact_type === "email" ? "email" : "mobilephone";
    const body = { fields: [{ objectTypeId: "0-1", name: field, value: payload.contact }], context: { pageUri: location.origin + location.pathname, pageName: "Morona Survey" } };
    const response = await fetch(`${HUBSPOT_HOST}/submissions/v3/integration/submit/${HUBSPOT_PORTAL_ID}/${HUBSPOT_FORM_ID}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: timeout(15000)
    });
    if (!response.ok) throw new Error(`HubSpot returned ${response.status}`);
    return true;
  };
})();
