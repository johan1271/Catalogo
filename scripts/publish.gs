/**
 * Paste this into Extensions → Apps Script of your Google Sheet.
 * Save, reload the sheet, and a "🛍 Catálogo" menu appears at the top.
 *
 * Replace BUILD_HOOK with the deploy hook URL from Cloudflare Pages
 * or Netlify (see README, step 5).
 *
 * The menu labels and alerts stay in Spanish: the shop owner reads them.
 * So do the column names, which must match the headers in the sheet.
 */

const BUILD_HOOK = 'PEGA_AQUI_TU_BUILD_HOOK';

const SHEET_NAME = 'Productos';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🛍 Catálogo')
    .addItem('Publicar cambios en la web', 'publish')
    .addSeparator()
    .addItem('Revisar la hoja antes de publicar', 'review')
    .addItem('Copiar id sugerido de la fila activa', 'suggestId')
    .addToUi();
}

function publish() {
  const ui = SpreadsheetApp.getUi();

  const problems = findProblems();
  if (problems.length) {
    const proceed = ui.alert(
      'Hay cosas para revisar',
      problems.join('\n') + '\n\n¿Publicar de todas formas?',
      ui.ButtonSet.YES_NO
    );
    if (proceed !== ui.Button.YES) return;
  }

  try {
    const res = UrlFetchApp.fetch(BUILD_HOOK, {
      method: 'post',
      muteHttpExceptions: true,
    });
    const status = res.getResponseCode();
    if (status >= 200 && status < 300) {
      ui.alert('Publicando 🚀', 'En 1 o 2 minutos los cambios están en la web.', ui.ButtonSet.OK);
    } else {
      ui.alert('No se pudo publicar', 'El servidor respondió ' + status + '. Revisa el BUILD_HOOK.', ui.ButtonSet.OK);
    }
  } catch (e) {
    ui.alert('No se pudo publicar', String(e), ui.ButtonSet.OK);
  }
}

function review() {
  const problems = findProblems();
  SpreadsheetApp.getUi().alert(
    problems.length ? 'Para revisar' : 'Todo en orden ✓',
    problems.length ? problems.join('\n') : 'La hoja se ve bien. Puedes publicar.',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/** Returns a list of warnings: duplicate ids, incomplete rows, etc. */
function findProblems() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) return ['No existe una pestaña llamada "' + SHEET_NAME + '".'];

  const data = sheet.getDataRange().getValues();
  const headers = data[0].map((h) => String(h).trim().toLowerCase());
  const col = (name) => headers.indexOf(name);

  const warnings = [];
  const seenIds = {};

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const id = String(row[col('id')] || '').trim();
    const name = String(row[col('nombre')] || '').trim();
    if (!id && !name) continue;

    const n = i + 1;
    if (!id) warnings.push('Fila ' + n + ': falta el id.');
    if (!name) warnings.push('Fila ' + n + ': falta el nombre.');
    if (!String(row[col('precio')] || '').trim()) warnings.push('Fila ' + n + ': falta el precio.');
    if (!String(row[col('categoria')] || '').trim()) warnings.push('Fila ' + n + ': falta la categoría.');
    if (!String(row[col('num_fotos')] || '').trim()) warnings.push('Fila ' + n + ': falta num_fotos.');
    if (/[A-Z\s]/.test(id)) warnings.push('Fila ' + n + ': el id no debe tener mayúsculas ni espacios.');
    if (id && seenIds[id]) warnings.push('Fila ' + n + ': el id "' + id + '" ya está en la fila ' + seenIds[id] + '.');
    if (id) seenIds[id] = n;
  }

  return warnings;
}

/** Builds a clean id from the name and brand of the selected row. */
function suggestId() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const row = sheet.getActiveCell().getRow();
  if (row < 2) return;

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .map((h) => String(h).trim().toLowerCase());
  const col = (name) => headers.indexOf(name) + 1;

  const name = sheet.getRange(row, col('nombre')).getValue();
  const brand = sheet.getRange(row, col('marca')).getValue();

  const clean = (brand + ' ' + name)
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 44);

  const suffix = ('00' + (row - 1)).slice(-3);
  sheet.getRange(row, col('id')).setValue(clean + '-' + suffix);
}
