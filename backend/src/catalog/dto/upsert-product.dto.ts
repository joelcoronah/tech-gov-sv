import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';

const UPC_REGEX = /^[0-9]{11,12}$/;
const MAX_DESCRIPTION_LENGTH = 500;

function IsNonEmptyString(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isNonEmptyString',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && value.length > 0;
        },
      },
    });
  };
}

function IsValidUpcFormat(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isValidUpcFormat',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null || value === '') {
            return true;
          }
          return typeof value === 'string' && UPC_REGEX.test(value);
        },
      },
    });
  };
}

function IsDescriptionString(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isDescriptionString',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string';
        },
      },
    });
  };
}

function MaxDescriptionLength(
  max: number,
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'maxDescriptionLength',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') {
            return true;
          }
          return value.length <= max;
        },
      },
    });
  };
}

export class UpsertProductDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty({ message: 'El código UPC es obligatorio' })
  @IsValidUpcFormat({
    message: 'El código UPC debe tener 11 o 12 dígitos',
  })
  upcCode: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsNonEmptyString({ message: 'La categoría es obligatoria' })
  categoryCode: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsNonEmptyString({ message: 'La subcategoría es obligatoria' })
  subCategoryCode: string;

  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) {
      return '';
    }
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsDescriptionString({ message: 'La descripción debe ser texto' })
  @MaxDescriptionLength(MAX_DESCRIPTION_LENGTH, {
    message: 'La descripción no puede exceder 500 caracteres',
  })
  upcDescription = '';
}
