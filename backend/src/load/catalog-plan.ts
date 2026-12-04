import { toUtcIso } from '../common/utc-iso.js';
import type { DuplicateUpcConflict } from './load-summary.js';

export type LineDisposition =
  'loaded' | 'duplicate_exact' | 'duplicate_upc_conflict' | 'invalid';

export type CatalogPlanCategory = {
  code: string;
  name: string;
};

export type CatalogPlanSubcategory = {
  code: string;
  name: string;
  categoryCode: string;
};

export type CatalogPlanProduct = {
  lineNumber: number;
  sourceId: string;
  upcCode: string;
  upcDescription: string;
  categoryCode: string;
  subCategoryCode: string;
  dateAdded: string;
  updatedDate: string;
  addedBy: string;
  modifiedBy: string;
};

export type CatalogPlanLine = {
  lineNumber: number;
  rawLine: string;
  sourceId: string | null;
  disposition: LineDisposition;
  reasons: string[];
  notes: string[];
  upcCode: string | null;
};

export type CatalogPlan = {
  categories: CatalogPlanCategory[];
  subcategories: CatalogPlanSubcategory[];
  products: CatalogPlanProduct[];
  lines: CatalogPlanLine[];
  conflicts: DuplicateUpcConflict[];
};

const VALID_UPC_REGEX = /^[0-9]{11,12}$/;
const PACK_SEGMENT_REGEX = /^\s*Pack\s+\d+\s*$/i;
const CODE_REGEX = /^[A-Za-z0-9-]+$/;
const ISO_UTC_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const DAY_FIRST_REGEX =
  /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/;

function parseCsvLine(line: string): string[] | null {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  let atFieldStart = true;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
          const next = line[i + 1];
          if (next !== undefined && next !== ',') {
            return null;
          }
        }
      } else {
        current += ch;
      }
    } else if (atFieldStart && ch === '"') {
      inQuotes = true;
      atFieldStart = false;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
      atFieldStart = true;
    } else {
      current += ch;
      atFieldStart = false;
    }
  }

  if (inQuotes) {
    return null;
  }

  fields.push(current);
  return fields;
}

function buildValidatedUtcDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): Date | null {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second
  ) {
    return null;
  }

  return date;
}

function parseIsoUtcDate(raw: string): string | null {
  const match = ISO_UTC_REGEX.exec(raw.trim());
  if (!match) {
    return null;
  }
  const date = buildValidatedUtcDate(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
  return date ? toUtcIso(date) : null;
}

function parseCatalogDate(
  raw: string,
): { iso: string; normalized: boolean } | null {
  const iso = parseIsoUtcDate(raw);
  if (iso !== null) {
    return { iso, normalized: false };
  }

  const dayFirst = DAY_FIRST_REGEX.exec(raw.trim());
  if (!dayFirst) {
    return null;
  }

  const first = Number(dayFirst[1]);
  const second = Number(dayFirst[2]);
  const year = Number(dayFirst[3]);
  const hour = Number(dayFirst[4]);
  const minute = Number(dayFirst[5]);
  const secondPart = dayFirst[6] ? Number(dayFirst[6]) : 0;

  if (first <= 12) {
    return null;
  }

  const date = buildValidatedUtcDate(
    year,
    second,
    first,
    hour,
    minute,
    secondPart,
  );
  if (!date) {
    return null;
  }

  return { iso: toUtcIso(date), normalized: true };
}

function tryReconstructPackRow(fields: string[]): string[] | null {
  if (fields.length !== 10) {
    return null;
  }

  const [
    idPart,
    descPart,
    packPart,
    upcPart,
    catPart,
    subCatPart,
    dateAddedPart,
    updatedDatePart,
    addedByPart,
    modifiedByPart,
  ] = fields;

  if (!PACK_SEGMENT_REGEX.test(packPart)) {
    return null;
  }
  if (!VALID_UPC_REGEX.test(upcPart.trim())) {
    return null;
  }
  if (!CODE_REGEX.test(catPart.trim()) || !CODE_REGEX.test(subCatPart.trim())) {
    return null;
  }
  if (
    parseIsoUtcDate(dateAddedPart) === null ||
    parseIsoUtcDate(updatedDatePart) === null
  ) {
    return null;
  }

  return [
    idPart,
    `${descPart}, ${packPart.trim()}`,
    upcPart,
    catPart,
    subCatPart,
    dateAddedPart,
    updatedDatePart,
    addedByPart,
    modifiedByPart,
  ];
}

function isExactDuplicate(
  existing: CatalogPlanProduct,
  candidate: Omit<CatalogPlanProduct, 'lineNumber'>,
): boolean {
  return (
    existing.sourceId === candidate.sourceId &&
    existing.upcDescription === candidate.upcDescription &&
    existing.upcCode === candidate.upcCode &&
    existing.categoryCode === candidate.categoryCode &&
    existing.subCategoryCode === candidate.subCategoryCode &&
    existing.dateAdded === candidate.dateAdded &&
    existing.updatedDate === candidate.updatedDate &&
    existing.addedBy === candidate.addedBy &&
    existing.modifiedBy === candidate.modifiedBy
  );
}

export function buildCatalogPlan(content: string): CatalogPlan {
  const normalizedContent = content.replace(/^\uFEFF/, '');
  const rawLines = normalizedContent.split(/\r?\n/);

  const categoriesMap = new Map<string, CatalogPlanCategory>();
  const subcategoriesMap = new Map<string, CatalogPlanSubcategory>();
  const subcategoryToCategory = new Map<string, string>();
  const productsByUpc = new Map<string, CatalogPlanProduct>();
  const products: CatalogPlanProduct[] = [];
  const lines: CatalogPlanLine[] = [];
  const conflicts: DuplicateUpcConflict[] = [];

  for (let index = 1; index < rawLines.length; index += 1) {
    const rawLine = rawLines[index];
    if (rawLine.trim() === '') {
      continue;
    }

    const lineNumber = index + 1;
    const notes: string[] = [];
    const parsed = parseCsvLine(rawLine);

    if (parsed === null) {
      lines.push({
        lineNumber,
        rawLine,
        sourceId: null,
        disposition: 'invalid',
        reasons: ['unparsed_columns'],
        notes,
        upcCode: null,
      });
      continue;
    }

    let fields = parsed;
    if (fields.length !== 9) {
      const reconstructed = tryReconstructPackRow(fields);
      if (reconstructed === null) {
        const rawId = fields[0]?.trim() ?? '';
        lines.push({
          lineNumber,
          rawLine,
          sourceId: rawId || null,
          disposition: 'invalid',
          reasons: ['unparsed_columns'],
          notes,
          upcCode: null,
        });
        continue;
      }
      fields = reconstructed;
      notes.push('reconstructed');
    }

    const [
      rawSourceId,
      rawDescription,
      rawUpc,
      rawCategory,
      rawSubCategory,
      rawDateAdded,
      rawUpdatedDate,
      rawAddedBy,
      rawModifiedBy,
    ] = fields;

    const sourceId = rawSourceId.trim();
    const upcDescription = rawDescription.trim();
    const upcCode = rawUpc.trim();
    const categoryCode = rawCategory.trim().toUpperCase();
    const subCategoryCode = rawSubCategory.trim().toUpperCase();
    const addedBy = rawAddedBy.trim();
    const modifiedBy = rawModifiedBy.trim();

    if (upcCode !== rawUpc) {
      notes.push('upc_trimmed');
    }

    if (
      (categoryCode !== '' && categoryCode !== rawCategory) ||
      (subCategoryCode !== '' && subCategoryCode !== rawSubCategory)
    ) {
      notes.push('category_normalized');
    }

    const reasons: string[] = [];
    const hasValidUpc = VALID_UPC_REGEX.test(upcCode);
    if (!hasValidUpc) {
      reasons.push('invalid_upc');
    }

    if (categoryCode === '') {
      reasons.push('missing_category');
    }

    if (subCategoryCode === '') {
      reasons.push('missing_subcategory');
    }

    if (categoryCode !== '' && subCategoryCode !== '') {
      const knownCategory = subcategoryToCategory.get(subCategoryCode);
      const prefixMismatch =
        subCategoryCode.includes('-') &&
        subCategoryCode.split('-')[0] !== categoryCode;

      if (
        (knownCategory !== undefined && knownCategory !== categoryCode) ||
        prefixMismatch
      ) {
        reasons.push('subcategory_category_mismatch');
      }
    }

    const parsedDateAdded = parseCatalogDate(rawDateAdded);
    const parsedUpdatedDate = parseCatalogDate(rawUpdatedDate);
    if (parsedDateAdded === null || parsedUpdatedDate === null) {
      reasons.push('invalid_date');
    } else if (parsedDateAdded.normalized || parsedUpdatedDate.normalized) {
      notes.push('date_normalized');
    }

    if (reasons.length > 0) {
      lines.push({
        lineNumber,
        rawLine,
        sourceId: sourceId || null,
        disposition: 'invalid',
        reasons,
        notes,
        upcCode: hasValidUpc ? upcCode : null,
      });
      continue;
    }

    const candidate: Omit<CatalogPlanProduct, 'lineNumber'> = {
      sourceId,
      upcCode,
      upcDescription,
      categoryCode,
      subCategoryCode,
      dateAdded: parsedDateAdded!.iso,
      updatedDate: parsedUpdatedDate!.iso,
      addedBy,
      modifiedBy,
    };

    const existing = productsByUpc.get(upcCode);
    if (existing !== undefined) {
      if (isExactDuplicate(existing, candidate)) {
        lines.push({
          lineNumber,
          rawLine,
          sourceId: sourceId || null,
          disposition: 'duplicate_exact',
          reasons: [],
          notes,
          upcCode,
        });
      } else {
        lines.push({
          lineNumber,
          rawLine,
          sourceId: sourceId || null,
          disposition: 'duplicate_upc_conflict',
          reasons: [],
          notes,
          upcCode,
        });
        conflicts.push({
          upcCode,
          keptSourceId: existing.sourceId,
          keptDescription: existing.upcDescription,
          skippedSourceId: sourceId,
          skippedDescription: upcDescription,
        });
      }
      continue;
    }

    if (!categoriesMap.has(categoryCode)) {
      categoriesMap.set(categoryCode, {
        code: categoryCode,
        name: categoryCode,
      });
    }

    if (!subcategoriesMap.has(subCategoryCode)) {
      subcategoriesMap.set(subCategoryCode, {
        code: subCategoryCode,
        name: subCategoryCode,
        categoryCode,
      });
    }

    subcategoryToCategory.set(subCategoryCode, categoryCode);

    const product: CatalogPlanProduct = {
      lineNumber,
      ...candidate,
    };
    productsByUpc.set(upcCode, product);
    products.push(product);

    lines.push({
      lineNumber,
      rawLine,
      sourceId: sourceId || null,
      disposition: 'loaded',
      reasons: [],
      notes,
      upcCode,
    });
  }

  return {
    categories: Array.from(categoriesMap.values()).sort((a, b) =>
      a.code.localeCompare(b.code),
    ),
    subcategories: Array.from(subcategoriesMap.values()).sort((a, b) =>
      a.code.localeCompare(b.code),
    ),
    products,
    lines,
    conflicts,
  };
}
