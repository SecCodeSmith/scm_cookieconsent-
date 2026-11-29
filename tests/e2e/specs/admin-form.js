// Back-office helpers for the settings of change fix-consent-gaps-and-cookieless-measurement: find the form that carries a
// setting, read what a browser would submit, and replay it as a hand-made request (GET, wrong token, invalid value).
// The tab that hosts a new setting is not fixed by the design, so the form is found by the field name.
const SETTING_TABS = ['gcm', 'integrations', 'conversions', 'settings', 'appearance'];

/** Open the configuration tabs in turn; returns the tab that has an input named `fieldName`, or null. */
async function openTabWithField(admin, configureUrl, fieldName) {
  for (const tab of SETTING_TABS) {
    await admin.goto(`${configureUrl}&scm_tab=${tab}`);
    if (await admin.locator(`[name="${fieldName}"]`).count()) { return tab; }
  }
  return null;
}

/**
 * What the form that holds `fieldName` would submit: its action, every successful control as [name, value] pairs
 * (a checked radio or checkbox, a text input, a selected option, a hidden input) and the name of its submit button.
 */
async function formSnapshot(admin, fieldName) {
  return admin.locator(`[name="${fieldName}"]`).first().evaluate((field) => {
    const form = field.form;
    const pairs = [];
    form.querySelectorAll('input[name], select[name], textarea[name]').forEach((el) => {
      if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) { return; }
      if (el.type === 'submit' || el.type === 'button' || el.type === 'file') { return; }
      if (el.tagName === 'SELECT' && el.multiple) {
        Array.from(el.selectedOptions).forEach((option) => pairs.push([el.name, option.value]));
        return;
      }
      pairs.push([el.name, el.value]);
    });
    const submit = form.querySelector('button[type="submit"][name]');
    return { action: form.action, pairs, submitName: submit ? submit.name : null };
  });
}

/** The snapshot as a urlencoded body with `fieldName` replaced by `value` and the submit button added. */
function bodyOf(snapshot, fieldName, value) {
  const params = new URLSearchParams();
  snapshot.pairs.filter(([name]) => name !== fieldName).forEach(([name, v]) => params.append(name, v));
  params.append(fieldName, value);
  if (snapshot.submitName) { params.append(snapshot.submitName, '1'); }
  return params;
}

/** A hand-made POST of the form with `fieldName` set to `value`; `action` defaults to the form's own URL. */
function postForm(admin, snapshot, fieldName, value, action = snapshot.action) {
  return admin.request.post(action, {
    data: bodyOf(snapshot, fieldName, value).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    failOnStatusCode: false,
  });
}

/** The same fields sent as a GET query on the form's URL. */
function getForm(admin, snapshot, fieldName, value, action = snapshot.action) {
  const url = new URL(action);
  bodyOf(snapshot, fieldName, value).forEach((v, name) => url.searchParams.append(name, v));
  return admin.request.get(url.toString(), { failOnStatusCode: false });
}

/** The form's action URL with its admin token replaced by a wrong one, or removed when `token` is null. */
function actionWithToken(snapshot, token) {
  const url = new URL(snapshot.action);
  ['token', '_token'].forEach((name) => { if (url.searchParams.has(name)) { url.searchParams.delete(name); } });
  if (token !== null) { url.searchParams.set('token', token); }
  return url.toString();
}

module.exports = { openTabWithField, formSnapshot, postForm, getForm, actionWithToken };
