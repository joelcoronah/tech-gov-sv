'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, api, type ApiFieldError } from '@/lib/api';
import {
  clearCatalogFlash,
  PRODUCT_SAVED_MESSAGE,
  setCatalogFlash,
  type CategoryResponse,
  type ProductResponse,
  type SubcategoryResponse,
} from '@/lib/catalog';

interface CreateProductFormProps {
  mode: 'create';
}

interface EditProductFormProps {
  mode: 'edit';
  initialProduct: ProductResponse;
}

export type ProductFormProps = CreateProductFormProps | EditProductFormProps;

type ProductFormField =
  | 'upcCode'
  | 'upcDescription'
  | 'categoryCode'
  | 'subCategoryCode';

type ProductFormErrors = Partial<Record<ProductFormField, string>>;

type AsyncListState<T> =
  | { status: 'idle'; items: T[] }
  | { status: 'loading'; items: T[] }
  | { status: 'ready'; items: T[] }
  | { status: 'error'; items: T[]; message: string };

const UPC_REGEX = /^[0-9]{11,12}$/;
const MAX_DESCRIPTION_LENGTH = 500;
const UPC_CONFLICT_MESSAGE = 'El código UPC ya existe';

function isProductFormField(field: string): field is ProductFormField {
  return (
    field === 'upcCode' ||
    field === 'upcDescription' ||
    field === 'categoryCode' ||
    field === 'subCategoryCode'
  );
}

function validateProductForm(values: {
  upcCode: string;
  upcDescription: string;
  categoryCode: string;
  subCategoryCode: string;
}): ProductFormErrors {
  const errors: ProductFormErrors = {};

  const trimmedUpc = values.upcCode.trim();
  if (trimmedUpc.length === 0) {
    errors.upcCode = 'El código UPC es obligatorio';
  } else if (!UPC_REGEX.test(trimmedUpc)) {
    errors.upcCode = 'El código UPC debe tener 11 o 12 dígitos';
  }

  if (values.upcDescription.trim().length > MAX_DESCRIPTION_LENGTH) {
    errors.upcDescription = 'La descripción no puede exceder 500 caracteres';
  }

  if (values.categoryCode.trim().length === 0) {
    errors.categoryCode = 'La categoría es obligatoria';
  }

  if (values.subCategoryCode.trim().length === 0) {
    errors.subCategoryCode = 'La subcategoría es obligatoria';
  }

  return errors;
}

function mapApiFieldErrors(errors?: ApiFieldError[]): {
  mapped: ProductFormErrors;
  unmapped: string[];
} {
  const mapped: ProductFormErrors = {};
  const unmapped: string[] = [];

  if (!errors) {
    return { mapped, unmapped };
  }

  for (const item of errors) {
    if (isProductFormField(item.field)) {
      if (!mapped[item.field]) {
        mapped[item.field] = item.message;
      }
    } else if (item.message.trim().length > 0) {
      unmapped.push(item.message);
    }
  }

  return { mapped, unmapped };
}

function fieldControlClasses(hasError: boolean, extraClasses = ''): string {
  const base =
    'block w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
  const border = hasError
    ? 'border-red-400 focus:border-red-600 focus:ring-red-600/15'
    : 'border-slate-300 focus:border-slate-900 focus:ring-slate-900/10';
  return extraClasses ? `${base} ${border} ${extraClasses}` : `${base} ${border}`;
}

export function ProductForm(props: ProductFormProps) {
  const router = useRouter();

  const mode = props.mode;
  const initialProduct = props.mode === 'edit' ? props.initialProduct : null;
  const initialCategoryCode = initialProduct?.categoryCode ?? '';

  const upcId = useId();
  const upcHintId = useId();
  const upcErrorId = useId();
  const descriptionId = useId();
  const descriptionHintId = useId();
  const descriptionErrorId = useId();
  const categoryId = useId();
  const categoryErrorId = useId();
  const subCategoryId = useId();
  const subCategoryErrorId = useId();

  const [upcCode, setUpcCode] = useState(initialProduct?.upcCode ?? '');
  const [upcDescription, setUpcDescription] = useState(
    initialProduct?.upcDescription ?? '',
  );
  const [categoryCode, setCategoryCode] = useState(initialCategoryCode);
  const [subCategoryCode, setSubCategoryCode] = useState(
    initialProduct?.subCategoryCode ?? '',
  );

  const [categoriesState, setCategoriesState] = useState<
    AsyncListState<CategoryResponse>
  >({ status: 'loading', items: [] });
  const [subcategoriesState, setSubcategoriesState] = useState<
    AsyncListState<SubcategoryResponse>
  >(() =>
    initialCategoryCode
      ? { status: 'loading', items: [] }
      : { status: 'idle', items: [] },
  );

  const [categoriesReloadCount, setCategoriesReloadCount] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<ProductFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const subcategoryRequestIdRef = useRef(0);
  const categoryCodeRef = useRef(initialCategoryCode);
  const shouldResetOnHideRef = useRef(false);

  const fetchSubcategories = useCallback(
    (targetCategoryCode: string, requestId: number) => {
      api<SubcategoryResponse[]>(
        `/categories/${encodeURIComponent(targetCategoryCode)}/subcategories`,
      )
        .then((items) => {
          if (subcategoryRequestIdRef.current !== requestId) {
            return;
          }
          setSubcategoriesState({ status: 'ready', items });
        })
        .catch((error: unknown) => {
          if (subcategoryRequestIdRef.current !== requestId) {
            return;
          }
          if (error instanceof ApiError && error.status === 401) {
            return;
          }
          setSubcategoriesState({
            status: 'error',
            items: [],
            message:
              error instanceof ApiError
                ? error.message
                : 'No se pudieron cargar las subcategorías. Intenta nuevamente.',
          });
        });
    },
    [],
  );

  useLayoutEffect(() => {
    return () => {
      setSubmitting(false);
      if (!shouldResetOnHideRef.current) {
        return;
      }
      shouldResetOnHideRef.current = false;
      if (mode === 'create') {
        subcategoryRequestIdRef.current += 1;
        categoryCodeRef.current = '';
        setUpcCode('');
        setUpcDescription('');
        setCategoryCode('');
        setSubCategoryCode('');
        setSubcategoriesState({ status: 'idle', items: [] });
        setFieldErrors({});
        setFormError(null);
      }
    };
  }, [mode]);

  useEffect(() => {
    clearCatalogFlash();
  }, []);

  useEffect(() => {
    let cancelled = false;

    api<CategoryResponse[]>('/categories')
      .then((items) => {
        if (!cancelled) {
          setCategoriesState({ status: 'ready', items });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          return;
        }
        setCategoriesState({
          status: 'error',
          items: [],
          message:
            error instanceof ApiError
              ? error.message
              : 'No se pudieron cargar las categorías. Intenta nuevamente.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [categoriesReloadCount]);

  useEffect(() => {
    const activeCategoryCode = categoryCodeRef.current.trim();
    if (activeCategoryCode.length > 0) {
      const requestId = ++subcategoryRequestIdRef.current;
      fetchSubcategories(activeCategoryCode, requestId);
    }

    return () => {
      subcategoryRequestIdRef.current += 1;
    };
  }, [fetchSubcategories]);

  function clearFieldError(field: ProductFormField) {
    setFieldErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function handleCategoryChange(nextCategoryCode: string) {
    const requestId = ++subcategoryRequestIdRef.current;

    categoryCodeRef.current = nextCategoryCode;
    setCategoryCode(nextCategoryCode);
    setSubCategoryCode('');
    clearFieldError('categoryCode');
    clearFieldError('subCategoryCode');

    if (nextCategoryCode.trim().length === 0) {
      setSubcategoriesState({ status: 'idle', items: [] });
      return;
    }

    setSubcategoriesState({ status: 'loading', items: [] });
    fetchSubcategories(nextCategoryCode, requestId);
  }

  function handleRetryCategories() {
    setCategoriesState({ status: 'loading', items: [] });
    setCategoriesReloadCount((count) => count + 1);
  }

  function handleRetrySubcategories() {
    if (categoryCode.trim().length === 0) {
      return;
    }
    const requestId = ++subcategoryRequestIdRef.current;
    setSubcategoriesState({ status: 'loading', items: [] });
    fetchSubcategories(categoryCode, requestId);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setFormError(null);

    const validationErrors = validateProductForm({
      upcCode,
      upcDescription,
      categoryCode,
      subCategoryCode,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const payload = {
      upcCode: upcCode.trim(),
      upcDescription: upcDescription.trim(),
      categoryCode: categoryCode.trim(),
      subCategoryCode: subCategoryCode.trim(),
    };

    try {
      switch (props.mode) {
        case 'create':
          await api<ProductResponse>('/products', {
            method: 'POST',
            body: payload,
          });
          break;
        case 'edit':
          await api<ProductResponse>(`/products/${props.initialProduct.id}`, {
            method: 'PATCH',
            body: payload,
          });
          break;
        default: {
          const exhaustive: never = props;
          return exhaustive;
        }
      }

      shouldResetOnHideRef.current = true;
      setCatalogFlash(PRODUCT_SAVED_MESSAGE);
      router.push('/products');
    } catch (error: unknown) {
      setSubmitting(false);

      if (error instanceof ApiError) {
        if (error.status === 401) {
          return;
        }

        if (error.status === 409) {
          const message =
            error.message.trim().length > 0
              ? error.message
              : UPC_CONFLICT_MESSAGE;
          setFieldErrors({ upcCode: message });
          return;
        }

        if (error.status === 400) {
          const { mapped, unmapped } = mapApiFieldErrors(error.errors);
          const hasMapped = Object.keys(mapped).length > 0;
          if (hasMapped) {
            setFieldErrors(mapped);
          }
          if (!hasMapped) {
            setFormError(error.message);
          } else if (unmapped.length > 0) {
            setFormError(unmapped.join(' '));
          }
          return;
        }

        setFormError(error.message);
        return;
      }

      setFormError('No se pudo guardar el producto. Intenta nuevamente.');
    }
  }

  const cancelHref =
    props.mode === 'edit' ? `/products/${props.initialProduct.id}` : '/products';

  const isLoadingCategories = categoriesState.status === 'loading';
  const isLoadingSubcategories = subcategoriesState.status === 'loading';
  const isCategoryDisabled =
    submitting || categoriesState.status !== 'ready';
  const isSubcategoryDisabled =
    submitting ||
    categoryCode.trim().length === 0 ||
    subcategoriesState.status !== 'ready';

  let categoryPlaceholder = 'Selecciona una categoría';
  switch (categoriesState.status) {
    case 'idle':
    case 'ready':
      categoryPlaceholder = 'Selecciona una categoría';
      break;
    case 'loading':
      categoryPlaceholder = 'Cargando categorías…';
      break;
    case 'error':
      categoryPlaceholder = 'No se pudieron cargar categorías';
      break;
    default: {
      const exhaustive: never = categoriesState;
      return exhaustive;
    }
  }

  let subcategoryPlaceholder = 'Selecciona primero una categoría';
  switch (subcategoriesState.status) {
    case 'idle':
      subcategoryPlaceholder = 'Selecciona primero una categoría';
      break;
    case 'loading':
      subcategoryPlaceholder = 'Cargando subcategorías…';
      break;
    case 'ready':
      subcategoryPlaceholder =
        subcategoriesState.items.length > 0
          ? 'Selecciona una subcategoría'
          : 'Sin subcategorías disponibles';
      break;
    case 'error':
      subcategoryPlaceholder = 'No se pudieron cargar subcategorías';
      break;
    default: {
      const exhaustive: never = subcategoriesState;
      return exhaustive;
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="border-b border-slate-200 bg-slate-50/60 px-6 py-3">
        <h2 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
          Datos del producto
        </h2>
      </div>

      <div className="space-y-5 p-6">
        {formError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <p className="font-medium">{formError}</p>
          </div>
        )}

        {categoriesState.status === 'error' && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 sm:flex-row sm:items-center"
          >
            <p>{categoriesState.message}</p>
            <button
              type="button"
              onClick={handleRetryCategories}
              className="inline-flex shrink-0 items-center rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor={upcId}
            className="block text-sm font-medium text-slate-800"
          >
            Código UPC <span className="text-red-600">*</span>
          </label>
          <input
            id={upcId}
            name="upcCode"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.upcCode)}
            aria-describedby={
              fieldErrors.upcCode ? `${upcHintId} ${upcErrorId}` : upcHintId
            }
            disabled={submitting}
            value={upcCode}
            onChange={(event) => {
              setUpcCode(event.target.value);
              clearFieldError('upcCode');
            }}
            placeholder="000000000097"
            className={fieldControlClasses(
              Boolean(fieldErrors.upcCode),
              'font-mono',
            )}
          />
          <p id={upcHintId} className="text-xs text-slate-500">
            11 o 12 dígitos numéricos. Se conservan los ceros a la izquierda.
          </p>
          {fieldErrors.upcCode && (
            <p
              id={upcErrorId}
              role="alert"
              className="text-xs font-medium text-red-700"
            >
              {fieldErrors.upcCode}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={descriptionId}
            className="block text-sm font-medium text-slate-800"
          >
            Descripción{' '}
            <span className="font-normal text-slate-500">(opcional)</span>
          </label>
          <input
            id={descriptionId}
            name="upcDescription"
            type="text"
            autoComplete="off"
            aria-invalid={Boolean(fieldErrors.upcDescription)}
            aria-describedby={
              fieldErrors.upcDescription
                ? `${descriptionHintId} ${descriptionErrorId}`
                : descriptionHintId
            }
            disabled={submitting}
            value={upcDescription}
            onChange={(event) => {
              setUpcDescription(event.target.value);
              clearFieldError('upcDescription');
            }}
            placeholder="Ej. Galletas integrales 180 g"
            className={fieldControlClasses(Boolean(fieldErrors.upcDescription))}
          />
          <p id={descriptionHintId} className="text-xs text-slate-500">
            Máximo 500 caracteres. Puede dejarse vacía.
          </p>
          {fieldErrors.upcDescription && (
            <p
              id={descriptionErrorId}
              role="alert"
              className="text-xs font-medium text-red-700"
            >
              {fieldErrors.upcDescription}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor={categoryId}
              className="block text-sm font-medium text-slate-800"
            >
              Categoría <span className="text-red-600">*</span>
            </label>
            <select
              id={categoryId}
              name="categoryCode"
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.categoryCode)}
              aria-describedby={
                fieldErrors.categoryCode ? categoryErrorId : undefined
              }
              disabled={isCategoryDisabled}
              value={categoryCode}
              onChange={(event) => handleCategoryChange(event.target.value)}
              className={fieldControlClasses(Boolean(fieldErrors.categoryCode))}
            >
              <option value="">{categoryPlaceholder}</option>
              {categoriesState.items.map((category) => (
                <option key={category.code} value={category.code}>
                  {category.code} — {category.name}
                </option>
              ))}
            </select>
            {fieldErrors.categoryCode && (
              <p
                id={categoryErrorId}
                role="alert"
                className="text-xs font-medium text-red-700"
              >
                {fieldErrors.categoryCode}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={subCategoryId}
              className="block text-sm font-medium text-slate-800"
            >
              Subcategoría <span className="text-red-600">*</span>
            </label>
            <select
              id={subCategoryId}
              name="subCategoryCode"
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.subCategoryCode)}
              aria-describedby={
                fieldErrors.subCategoryCode ? subCategoryErrorId : undefined
              }
              disabled={isSubcategoryDisabled}
              value={subCategoryCode}
              onChange={(event) => {
                setSubCategoryCode(event.target.value);
                clearFieldError('subCategoryCode');
              }}
              className={fieldControlClasses(
                Boolean(fieldErrors.subCategoryCode),
              )}
            >
              <option value="">{subcategoryPlaceholder}</option>
              {subcategoriesState.items.map((subcategory) => (
                <option key={subcategory.code} value={subcategory.code}>
                  {subcategory.code} — {subcategory.name}
                </option>
              ))}
            </select>
            {subcategoriesState.status === 'error' && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 text-xs text-red-700"
              >
                <span>{subcategoriesState.message}</span>
                <button
                  type="button"
                  onClick={handleRetrySubcategories}
                  className="shrink-0 font-medium underline underline-offset-2 hover:text-red-900 cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            )}
            {fieldErrors.subCategoryCode && (
              <p
                id={subCategoryErrorId}
                role="alert"
                className="text-xs font-medium text-red-700"
              >
                {fieldErrors.subCategoryCode}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50/60 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={submitting || isLoadingCategories || isLoadingSubcategories}
          className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:bg-slate-400 cursor-pointer"
        >
          {submitting ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
