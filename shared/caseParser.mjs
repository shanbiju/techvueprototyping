/**
 * TechVue Prototyping — Shared STL / Folder Parser
 * Pure ES module compatible with both Node.js (Windows Sync Agent) and Vite/Vitest (Web App).
 */

export const PRINTABLE_EXTENSIONS = new Set([
  '.stl',
  '.3mf',
  '.form',
  '.step',
  '.stp',
  '.obj',
  '.gcode',
  '.ctb',
  '.cbddlp',
  '.phz',
  '.prz',
  '.3dm',
  '.slc',
  '.iges',
  '.igs',
  '.ply',
  '.dwg',
]);

export const ARCHIVE_EXTENSIONS = new Set(['.zip', '.rar', '.7z']);

export const TOP_FOLDER_TO_CATEGORY = new Map([
  ['1) fdm', 'FDM'],
  ['fdm', 'FDM'],
  ['2) sla', 'SLA_NORMAL'],
  ['sla', 'SLA_NORMAL'],
  ['dental', 'SLA_DENTAL'],
  ['jewellery', 'SLA_JEWELLERY'],
  ['jewelry', 'SLA_JEWELLERY'],
]);

/**
 * Parses folder names like "28-12-2026", "05-10-26", "06--09--2026", "2026-12-28".
 * Returns "YYYY-MM-DD" or null.
 */
export function parseFolderDate(segment) {
  if (!segment) return null;
  const trimmed = segment.trim();

  // DD-MM-YYYY or DD--MM--YYYY or DD.MM.YYYY or DD-MM-YY
  const dmy = trimmed.match(/^(\d{1,2})[-./_]{1,2}(\d{1,2})[-./_]{1,2}(\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2020 && year <= 2099) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // YYYY-MM-DD
  const ymd = trimmed.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2020 && year <= 2099) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Formats a Date or timestamp into IST YYYY-MM-DD.
 */
export function formatIstDate(input) {
  const date = input instanceof Date ? input : new Date(input || Date.now());
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Compresses sorted unique integers into compact ranges: [1,2,3,5,6] -> "1-3, 5-6"
 */
export function formatNumberRanges(numbers) {
  if (!numbers || numbers.length === 0) return '';
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(', ');
}

/**
 * Parses a single Dental STL filename for arch (lower/upper), template vs model, tray number, and patient hint.
 */
export function parseDentalFileName(fileName) {
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
  const base = dotIdx >= 0 ? fileName.slice(0, dotIdx) : fileName;

  if (ARCHIVE_EXTENSIONS.has(ext)) {
    return { arch: 'none', trayNumber: null, partKind: 'archive', patientHint: null };
  }
  if (!PRINTABLE_EXTENSIONS.has(ext)) {
    return { arch: 'none', trayNumber: null, partKind: 'part', patientHint: null };
  }

  const normalized = base.trim();

  // Detect Template -> displayed as T
  const isTemplate = /\btemplate\b/i.test(normalized) || /-\s*template\b/i.test(normalized);

  // Detect Arch
  let arch = 'none';
  if (/\blower(?:\s*jaw)?\b/i.test(normalized) || /^l\d+$/i.test(normalized)) {
    arch = 'lower';
  } else if (/\bupper(?:\s*jaw)?\b/i.test(normalized) || /^u\d+$/i.test(normalized)) {
    arch = 'upper';
  }

  // Extract Patient hint when files sit directly in a Doctor/Date folder (e.g. "Bobi Navin Upper jaw - 01 - Model.stl")
  let patientHint = null;
  const jawSplit = normalized.match(/^(.+?)\s+(?:lower|upper)(?:\s+jaw)?\b/i);
  if (jawSplit && jawSplit[1]) {
    patientHint = jawSplit[1].trim().replace(/[-_,]+$/, '').trim();
  }

  // Extract Tray Number
  let trayNumber = null;

  // Pattern 1: compact "l1" / "u2" / "L14"
  const compactMatch = normalized.match(/^[lu](\d{1,3})$/i);
  if (compactMatch) {
    trayNumber = Number(compactMatch[1]);
  }

  // Pattern 2: "Upper jaw - 01 - Model" or "Lower jaw - 18 - Template"
  if (trayNumber === null) {
    const jawNumMatch = normalized.match(/(?:lower|upper)(?:\s+jaw)?\s*[-_#\s]+(\d{1,3})\b/i);
    if (jawNumMatch) {
      trayNumber = Number(jawNumMatch[1]);
    }
  }

  // Pattern 3: "#20 lower" or "14 upper"
  if (trayNumber === null) {
    const beforeArchMatch = normalized.match(/#?\b(\d{1,3})\s+(?:lower|upper)(?:\s+jaw)?\b/i);
    if (beforeArchMatch) {
      trayNumber = Number(beforeArchMatch[1]);
    }
  }

  // Pattern 4: trailing number like "Model 12" or pure number "22.stl"
  if (trayNumber === null) {
    const pureOrTrailing = normalized.match(/^(?:.*?\s)?(\d{1,3})$/);
    if (pureOrTrailing) {
      trayNumber = Number(pureOrTrailing[1]);
    }
  }

  return {
    arch,
    trayNumber,
    partKind: isTemplate ? 'template' : 'model',
    patientHint,
  };
}

function isSubsetupOrDateFolder(name) {
  return (
    Boolean(parseFolderDate(name)) ||
    /subsetup/i.test(name) ||
    /^\d{2}-\d{2}-\d{4}_\d{2}-\d{2}-\d{2}/.test(name)
  );
}

/**
 * An extra piece of a tray is saved beside it with one more number: "Upper 13 1.stl" next to
 * "Upper 13.stl". Copies in subfolders, "- Copy" and "_A" files are not extra pieces.
 */
function isExtraPiece(file, siblingNames) {
  const name = String(file.relative_path || file.file_name || '').toLowerCase();
  const base = name.match(/^(.*\d)\s+\d{1,2}(\.[a-z0-9]+)$/);
  return Boolean(base && siblingNames.has(base[1] + base[2]));
}

/**
 * Computes Dental tray counts, ranges, and clean summary with T notation for templates.
 */
export function summarizeDentalFiles(parsedFiles) {
  const lowerNumbers = [];
  const upperNumbers = [];
  let lowerUntaggedModels = 0;
  let upperUntaggedModels = 0;
  let unarchModels = 0;
  let lowerTemplates = 0;
  let upperTemplates = 0;
  let otherTemplates = 0;
  let lowerExtra = 0;
  let upperExtra = 0;
  const names = new Set(parsedFiles.map((f) => String(f.relative_path || f.file_name || '').toLowerCase()));

  for (const pf of parsedFiles) {
    if (pf.part_kind === 'archive') continue;
    if (!PRINTABLE_EXTENSIONS.has(pf.file_ext)) continue;

    if (pf.part_kind === 'template') {
      if (pf.arch === 'lower') lowerTemplates += 1;
      else if (pf.arch === 'upper') upperTemplates += 1;
      else otherTemplates += 1;
      continue;
    }

    if (pf.arch !== 'none' && isExtraPiece(pf, names)) {
      if (pf.arch === 'lower') lowerExtra += 1;
      else upperExtra += 1;
      continue;
    }

    if (pf.arch === 'lower') {
      if (pf.tray_number !== null && pf.tray_number !== undefined) {
        lowerNumbers.push(pf.tray_number);
      } else {
        lowerUntaggedModels += 1;
      }
    } else if (pf.arch === 'upper') {
      if (pf.tray_number !== null && pf.tray_number !== undefined) {
        upperNumbers.push(pf.tray_number);
      } else {
        upperUntaggedModels += 1;
      }
    } else {
      unarchModels += 1;
    }
  }

  const lowerUnique = [...new Set(lowerNumbers)].sort((a, b) => a - b);
  const upperUnique = [...new Set(upperNumbers)].sort((a, b) => a - b);

  const lowerTrays = lowerUnique.length + lowerUntaggedModels + lowerExtra;
  const upperTrays = upperUnique.length + upperUntaggedModels + upperExtra;
  const templateCount = lowerTemplates + upperTemplates + otherTemplates;
  const totalUnits = lowerTrays + upperTrays + unarchModels + templateCount;

  const lowerRange =
    lowerUnique.length > 0
      ? formatNumberRanges(lowerUnique)
      : lowerUntaggedModels > 0
        ? `${lowerUntaggedModels}`
        : null;
  const upperRange =
    upperUnique.length > 0
      ? formatNumberRanges(upperUnique)
      : upperUntaggedModels > 0
        ? `${upperUntaggedModels}`
        : null;

  const parts = [];
  if (lowerTrays > 0 || lowerTemplates > 0) {
    const lBits = [];
    if (lowerTrays > 0) lBits.push(`${lowerRange} (${lowerTrays})`);
    if (lowerTemplates > 0) lBits.push(`${lowerTemplates}T`);
    parts.push(`L: ${lBits.join(' + ')}`);
  }
  if (upperTrays > 0 || upperTemplates > 0) {
    const uBits = [];
    if (upperTrays > 0) uBits.push(`${upperRange} (${upperTrays})`);
    if (upperTemplates > 0) uBits.push(`${upperTemplates}T`);
    parts.push(`U: ${uBits.join(' + ')}`);
  }
  if (otherTemplates > 0) {
    parts.push(`${otherTemplates}T`);
  }
  if (unarchModels > 0 && lowerTrays === 0 && upperTrays === 0) {
    parts.push(`${unarchModels} STL`);
  }

  const modelTotal = lowerTrays + upperTrays + unarchModels;
  let traySummary = parts.join(' | ');
  if (parts.length > 0 && modelTotal > 0 && templateCount > 0) {
    traySummary += ` · Total ${modelTotal} + ${templateCount}T`;
  } else if (parts.length > 0 && modelTotal > 0) {
    traySummary += ` = ${modelTotal}`;
  } else if (parts.length > 0 && templateCount > 0 && modelTotal === 0) {
    traySummary += ` (${templateCount}T)`;
  }

  return {
    lower_trays: lowerTrays,
    lower_range: lowerRange,
    upper_trays: upperTrays,
    upper_range: upperRange,
    template_count: templateCount,
    total_units: totalUnits,
    tray_summary: traySummary || `${totalUnits} files`,
  };
}

/**
 * Given a flat list of file descriptors relative to watch root (e.g. "Dental/Nikhil/28-12-2026/Aagni/Lower 1.stl"),
 * groups them into parsed ProtoCase payloads ready for `proto-sync-cases`.
 *
 * Each entry: { relativePath, sizeBytes, modifiedAt, addedAt? }
 */
export function buildCasesFromFileList(watchRootLabel, entries) {
  const buckets = new Map();

  for (const entry of entries) {
    const normRel = String(entry.relativePath || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    const segments = normRel.split('/').filter(Boolean);
    if (segments.length < 3) continue; // need Category/Client/File...

    const topKey = segments[0].toLowerCase();
    const category = TOP_FOLDER_TO_CATEGORY.get(topKey);
    if (!category) continue; // skip Settings, Quote, Test, Calibration folders

    const fileName = segments[segments.length - 1];
    const dotIdx = fileName.lastIndexOf('.');
    const fileExt = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
    if (!PRINTABLE_EXTENSIONS.has(fileExt) && !ARCHIVE_EXTENSIONS.has(fileExt)) continue;

    const clientName = segments[1];
    const middle = segments.slice(2, -1); // folders between Client and Filename

    let caseDate = null;
    let dateIdx = -1;
    for (let i = 0; i < middle.length; i++) {
      const parsed = parseFolderDate(middle[i]);
      if (parsed) {
        caseDate = parsed;
        dateIdx = i;
        break;
      }
    }

    let caseName = '';
    let bucketFolderRel = '';

    if (category === 'SLA_DENTAL') {
      const dentalInfo = parseDentalFileName(fileName);
      if (dateIdx >= 0) {
        const afterDate = middle.slice(dateIdx + 1);
        if (afterDate.length > 0 && !isSubsetupOrDateFolder(afterDate[0])) {
          // Standard Dental\<Doctor>\<Date>\<Patient>\...
          caseName = afterDate[0];
          bucketFolderRel = `${segments[0]}/${clientName}/${middle[dateIdx]}/${caseName}`;
        } else if (afterDate.length > 0 && isSubsetupOrDateFolder(afterDate[0])) {
          // Lava\03-12-2026\24-09-2026_Subsetup1\L2.stl
          caseName = `${clientName} (${middle[dateIdx]})`;
          bucketFolderRel = `${segments[0]}/${clientName}/${middle[dateIdx]}`;
        } else {
          // Files directly inside Date folder (e.g. Dr Juwin\08-12-2026\NAJIYA Lower jaw - 01 - Template.stl)
          caseName = dentalInfo.patientHint || `${clientName} (${middle[dateIdx]})`;
          bucketFolderRel = `${segments[0]}/${clientName}/${middle[dateIdx]}::${caseName}`;
        }
      } else {
        // No date folder under Doctor
        const subFolder = middle[0];
        caseName = subFolder || dentalInfo.patientHint || clientName;
        bucketFolderRel = subFolder
          ? `${segments[0]}/${clientName}/${subFolder}`
          : `${segments[0]}/${clientName}::${caseName}`;
      }
    } else if (category === 'SLA_JEWELLERY') {
      if (dateIdx >= 0) {
        const afterDate = middle.slice(dateIdx + 1);
        if (afterDate.length > 0) {
          caseName = afterDate[0];
          bucketFolderRel = `${segments[0]}/${clientName}/${middle[dateIdx]}/${caseName}`;
        } else {
          caseName = `${clientName} (${middle[dateIdx]})`;
          bucketFolderRel = `${segments[0]}/${clientName}/${middle[dateIdx]}`;
        }
      } else {
        const subFolder = middle[0];
        caseName = subFolder || clientName;
        bucketFolderRel = subFolder
          ? `${segments[0]}/${clientName}/${subFolder}`
          : `${segments[0]}/${clientName}`;
      }
    } else {
      // FDM or SLA_NORMAL
      if (dateIdx >= 0) {
        const afterDate = middle.slice(dateIdx + 1);
        caseName = afterDate.length > 0 ? afterDate[0] : `${clientName} (${middle[dateIdx]})`;
        bucketFolderRel = afterDate.length > 0
          ? `${segments[0]}/${clientName}/${middle[dateIdx]}/${afterDate[0]}`
          : `${segments[0]}/${clientName}/${middle[dateIdx]}`;
      } else if (middle.length > 0) {
        caseName = middle[0];
        bucketFolderRel = `${segments[0]}/${clientName}/${middle[0]}`;
      } else {
        caseName = clientName;
        bucketFolderRel = `${segments[0]}/${clientName}`;
      }
    }

    if (!caseDate) {
      caseDate = formatIstDate(entry.modifiedAt || Date.now());
    }

    const bucketKey = `${category}::${bucketFolderRel}`;
    if (!buckets.has(bucketKey)) {
      buckets.set(bucketKey, {
        category,
        client_name: clientName,
        case_name: caseName,
        case_date: caseDate,
        folder_path: `${watchRootLabel.replace(/\\+$/, '')}\\${bucketFolderRel.replace(/\//g, '\\')}`,
        latestModifiedMs: 0,
        lastAddedAt: null,
        files: [],
      });
    }

    const bucket = buckets.get(bucketKey);
    const modMs = entry.modifiedAt ? new Date(entry.modifiedAt).getTime() : 0;
    if (modMs > bucket.latestModifiedMs) {
      bucket.latestModifiedMs = modMs;
    }
    const addedAt = entry.addedAt ? new Date(entry.addedAt).toISOString() : null;
    if (addedAt && (!bucket.lastAddedAt || addedAt > bucket.lastAddedAt)) bucket.lastAddedAt = addedAt;

    const dentalParsed =
      category === 'SLA_DENTAL'
        ? parseDentalFileName(fileName)
        : {
            arch: 'none',
            trayNumber: null,
            partKind: ARCHIVE_EXTENSIONS.has(fileExt) ? 'archive' : 'part',
          };

    bucket.files.push({
      file_name: fileName,
      relative_path: normRel,
      file_ext: fileExt,
      file_size_bytes: entry.sizeBytes ?? 0,
      arch: dentalParsed.arch,
      tray_number: dentalParsed.trayNumber,
      part_kind: dentalParsed.partKind,
      file_modified_at: entry.modifiedAt ? new Date(entry.modifiedAt).toISOString() : null,
      file_added_at: entry.addedAt ? new Date(entry.addedAt).toISOString() : null,
    });
  }

    const results = [];
  for (const bucket of buckets.values()) {
    const printableFiles = bucket.files.filter((f) => PRINTABLE_EXTENSIONS.has(f.file_ext));
    const archiveFiles = bucket.files.filter((f) => ARCHIVE_EXTENSIONS.has(f.file_ext));

    // Never emit a phantom 0-tray Dental bucket caused by a stray .zip/.rar/.7z bundle alongside patient STLs
    if (printableFiles.length === 0 && (bucket.category === 'SLA_DENTAL' || bucket.folder_path.includes('::'))) {
      continue;
    }
    if (printableFiles.length === 0 && archiveFiles.length > 0 && buckets.size > 1) {
      // Check if same parent date/client already has printable cases
      const parentPrefix = bucket.folder_path.split('\\').slice(0, -1).join('\\');
      const siblingHasPrintable = [...buckets.values()].some(
        (other) =>
          other !== bucket &&
          other.folder_path.startsWith(parentPrefix) &&
          other.files.some((f) => PRINTABLE_EXTENSIONS.has(f.file_ext)),
      );
      if (siblingHasPrintable) continue;
    }

    const relevantFiles = printableFiles.length > 0 ? printableFiles : archiveFiles;

    // Pick primary format (STL > 3MF > FORM > STEP > 3DM > ZIP)
    const formatPriority = ['.stl', '.3mf', '.form', '.step', '.stp', '.3dm', '.obj', '.gcode', '.zip'];
    let primaryFormat = null;
    for (const ext of formatPriority) {
      if (relevantFiles.some((f) => f.file_ext === ext)) {
        primaryFormat = ext.replace('.', '').toUpperCase();
        break;
      }
    }
    if (!primaryFormat && relevantFiles[0]) {
      primaryFormat = relevantFiles[0].file_ext.replace('.', '').toUpperCase();
    }

    if (bucket.category === 'SLA_DENTAL') {
      const dental = summarizeDentalFiles(bucket.files);
      results.push({
        category: bucket.category,
        client_name: bucket.client_name,
        case_name: bucket.case_name,
        case_date: bucket.case_date,
        folder_path: bucket.folder_path,
        lower_trays: dental.lower_trays,
        lower_range: dental.lower_range,
        upper_trays: dental.upper_trays,
        upper_range: dental.upper_range,
        template_count: dental.template_count,
        total_units: dental.total_units,
        tray_summary: dental.tray_summary,
        file_count: relevantFiles.length,
        primary_format: primaryFormat,
        folder_modified_at: bucket.latestModifiedMs
          ? new Date(bucket.latestModifiedMs).toISOString()
          : null,
        last_file_added_at: bucket.lastAddedAt,
        files: bucket.files,
      });
    } else {
      const partCount = printableFiles.length > 0 ? printableFiles.length : archiveFiles.length;
      const partLabel =
        bucket.category === 'SLA_JEWELLERY'
          ? `${partCount} ${partCount === 1 ? 'design' : 'designs'}`
          : `${partCount} ${partCount === 1 ? 'part' : 'parts'}`;

      // For Jewellery with files directly under date folder (e.g. 318.stl), show design codes if <= 3 files
      let resolvedCaseName = bucket.case_name;
      if (
        bucket.category === 'SLA_JEWELLERY' &&
        resolvedCaseName.startsWith(`${bucket.client_name} (`) &&
        relevantFiles.length > 0 &&
        relevantFiles.length <= 4
      ) {
        resolvedCaseName = relevantFiles
          .map((f) => f.file_name.replace(/\.[^.]+$/, ''))
          .join(', ');
      }

      results.push({
        category: bucket.category,
        client_name: bucket.client_name,
        case_name: resolvedCaseName,
        case_date: bucket.case_date,
        folder_path: bucket.folder_path,
        lower_trays: 0,
        lower_range: null,
        upper_trays: 0,
        upper_range: null,
        template_count: 0,
        total_units: partCount,
        tray_summary: partLabel,
        file_count: relevantFiles.length,
        primary_format: primaryFormat,
        folder_modified_at: bucket.latestModifiedMs
          ? new Date(bucket.latestModifiedMs).toISOString()
          : null,
        last_file_added_at: bucket.lastAddedAt,
        files: bucket.files,
      });
    }
  }

  return results;
}
