import { readFileSync } from 'node:fs';
import path from 'node:path';
import { toUtcIso } from '../common/utc-iso.js';
import { buildCatalogPlan } from './catalog-plan.js';

const CSV_HEADER =
  'Id,UpcDescription,UpcCode,CategoryCode,SubCategoryCode,DateAdded,UpdatedDate,AddedBy,ModifiedBy';

describe('buildCatalogPlan', () => {
  it('clasifica, limpia y deduplica data/productos.csv segun las reglas del catalogo', () => {
    const csvPath = path.resolve(process.cwd(), '../data/productos.csv');
    const content = readFileSync(csvPath, 'utf8');
    const plan = buildCatalogPlan(content);

    expect(plan.lines).toHaveLength(120);
    expect(plan.products).toHaveLength(112);
    expect(plan.categories.map((c) => c.code).sort()).toEqual([
      'BEB',
      'LAC',
      'LIM',
      'PAN',
      'SNK',
    ]);
    expect(plan.categories.every((c) => c.name === c.code)).toBe(true);
    expect(plan.subcategories).toHaveLength(17);
    expect(plan.subcategories.every((s) => s.name === s.code)).toBe(true);
    expect(plan.products.filter((p) => p.sourceId === '50')).toHaveLength(2);
    expect(plan.products.map((p) => p.upcCode)).toEqual(
      expect.arrayContaining([
        '010433218194',
        '10433218194',
        '863794026546',
        '930103105183',
      ]),
    );
    expect(plan.products.map((p) => p.upcCode)).not.toContain('4.24E+11');
    expect(
      plan.products.filter((p) => p.upcCode === '731135748917'),
    ).toHaveLength(1);

    const orange = plan.products.find((p) => p.upcCode === '731135748917');
    expect(orange).toMatchObject({
      sourceId: '9',
      upcDescription: 'Jugo de Naranja 1L Pack 6',
    });
    expect(
      plan.products.some(
        (p) => p.upcDescription === 'Jugo de Naranja Natural 1L',
      ),
    ).toBe(false);
    expect(
      plan.products.some((p) => p.upcDescription === 'Pan Dulce Concha 4u'),
    ).toBe(false);

    expect(
      plan.lines.filter((l) => l.disposition === 'duplicate_exact'),
    ).toHaveLength(1);
    expect(
      plan.lines.filter((l) => l.disposition === 'duplicate_upc_conflict'),
    ).toHaveLength(1);
    expect(
      plan.lines
        .filter((l) => l.disposition === 'invalid')
        .map((l) => [l.lineNumber, l.reasons]),
    ).toEqual([
      [39, ['invalid_upc']],
      [45, ['invalid_upc']],
      [81, ['subcategory_category_mismatch']],
      [86, ['missing_category']],
      [91, ['missing_subcategory']],
      [101, ['invalid_date']],
    ]);

    const cereal = plan.products.find((p) => p.upcCode === '930103105183');
    expect(cereal?.upcDescription).toBe('Cereal Maíz Azucarado 500g, Pack 2');
    expect(plan.lines.find((l) => l.lineNumber === 116)?.notes).toContain(
      'reconstructed',
    );
    expect(plan.products.find((p) => p.sourceId === '116')?.dateAdded).toBe(
      '2026-03-15T10:00:00Z',
    );
    expect(
      plan.subcategories.find((s) => s.code === 'LAC-YOG')?.categoryCode,
    ).toBe('LAC');

    // Comillas escapadas, descripcion vacia permitida y updatedDate anterior a dateAdded
    expect(
      plan.products.find((p) => p.sourceId === '109')?.upcDescription,
    ).toBe('Galletas de Avena, Pasas y Miel 300g');
    expect(
      plan.products.find((p) => p.sourceId === '110')?.upcDescription,
    ).toBe('Agua "Premium" Alcalina 600ml');
    expect(
      plan.products.find((p) => p.sourceId === '111')?.upcDescription,
    ).toBe('');
    expect(plan.products.find((p) => p.sourceId === '117')).toMatchObject({
      dateAdded: '2026-06-20T10:00:00Z',
      updatedDate: '2026-01-05T09:00:00Z',
    });

    // Notas de limpieza
    expect(
      plan.lines.filter((l) => l.notes.includes('reconstructed')),
    ).toHaveLength(1);
    expect(
      plan.lines.filter((l) => l.notes.includes('upc_trimmed')),
    ).toHaveLength(1);
    expect(
      plan.lines.filter((l) => l.notes.includes('category_normalized')),
    ).toHaveLength(1);
    expect(
      plan.lines.filter((l) => l.notes.includes('date_normalized')),
    ).toHaveLength(1);
  });

  it('marca como invalida una fecha ambigua con primer numero <= 12', () => {
    const csv = [
      CSV_HEADER,
      '200,Producto Ambiguo,123456789012,PAN,PAN-DUL,02/03/2026 10:00,2026-04-02T18:45:00Z,kmartinez,kmartinez',
    ].join('\n');

    const plan = buildCatalogPlan(csv);

    expect(plan.products).toHaveLength(0);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]).toMatchObject({
      lineNumber: 2,
      sourceId: '200',
      disposition: 'invalid',
      reasons: ['invalid_date'],
    });
  });

  it('normaliza a UTC ISO una fecha dia/mes/anio cuando el dia es mayor que 12', () => {
    const csv = [
      CSV_HEADER,
      '201,Producto Fecha Normalizada,123456789013,PAN,PAN-DUL,15/03/2026 10:00,2026-04-02T18:45:00Z,kmartinez,kmartinez',
    ].join('\n');

    const plan = buildCatalogPlan(csv);

    expect(plan.products).toHaveLength(1);
    expect(plan.products[0]).toMatchObject({
      sourceId: '201',
      upcCode: '123456789013',
      dateAdded: '2026-03-15T10:00:00Z',
      updatedDate: '2026-04-02T18:45:00Z',
    });
    expect(plan.lines[0]).toMatchObject({
      disposition: 'loaded',
      notes: ['date_normalized'],
    });
  });

  it('marca unparsed_columns si una fila de 10 campos no cumple la regla de Pack', () => {
    const csv = [
      CSV_HEADER,
      '202,Texto,Extra,123456789014,SNK,SNK-GAL,2026-03-10T15:20:00Z,2026-04-02T18:45:00Z,jlopez,jlopez',
    ].join('\n');

    const plan = buildCatalogPlan(csv);

    expect(plan.products).toHaveLength(0);
    expect(plan.lines[0]).toMatchObject({
      disposition: 'invalid',
      reasons: ['unparsed_columns'],
    });
  });

  it('rechaza con subcategory_category_mismatch cuando SubCategoryCode no empieza con CategoryCode-', () => {
    const csv = [
      CSV_HEADER,
      '203,Agua Sin Prefijo,123456789015,BEB,AGU,2026-03-10T15:20:00Z,2026-04-02T18:45:00Z,jlopez,jlopez',
    ].join('\n');

    const plan = buildCatalogPlan(csv);

    expect(plan.products).toHaveLength(0);
    expect(plan.lines[0]).toMatchObject({
      disposition: 'invalid',
      reasons: ['subcategory_category_mismatch'],
    });
  });

  it('no agrega nota upc_trimmed cuando el UPC contiene solo espacios', () => {
    const csv = [
      CSV_HEADER,
      '204,Producto UPC Blanco,   ,BEB,BEB-AGU,2026-03-10T15:20:00Z,2026-04-02T18:45:00Z,jlopez,jlopez',
    ].join('\n');

    const plan = buildCatalogPlan(csv);

    expect(plan.products).toHaveLength(0);
    expect(plan.lines[0]).toMatchObject({
      disposition: 'invalid',
      reasons: ['invalid_upc'],
      notes: [],
    });
  });
});

describe('toUtcIso', () => {
  it('formatea una fecha en UTC sin milisegundos con sufijo Z', () => {
    expect(toUtcIso(new Date('2025-11-26T17:03:38.987Z'))).toBe(
      '2025-11-26T17:03:38Z',
    );
  });
});
