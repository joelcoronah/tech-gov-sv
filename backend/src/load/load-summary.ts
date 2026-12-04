export type DuplicateUpcConflict = {
  upcCode: string;
  keptSourceId: string;
  keptDescription: string;
  skippedSourceId: string;
  skippedDescription: string;
};

export type LoadSummary = {
  rowsRead: number;
  rawStored: number;
  categories: number;
  subcategories: number;
  productsInCatalog: number;
  productsInserted: number;
  productsUpdated: number;
  productsUnchanged: number;
  duplicateExact: number;
  duplicateUpcConflict: DuplicateUpcConflict[];
  invalid: { lineNumber: number; sourceId: string | null; reasons: string[] }[];
  notes: {
    reconstructed: number;
    upcTrimmed: number;
    categoryNormalized: number;
    dateNormalized: number;
  };
  usersReady: string[];
};
