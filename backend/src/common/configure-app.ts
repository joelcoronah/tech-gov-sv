import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { corsOptions } from './cors-options.js';

export interface FieldValidationError {
  field: string;
  message: string;
}

const PRIORITY_CONSTRAINTS = ['isNotEmpty', 'isDefined'] as const;

function sortConstraintEntries(
  constraints: Record<string, string>,
): Array<[string, string]> {
  return Object.entries(constraints).sort(([a], [b]) => {
    const aPriority = PRIORITY_CONSTRAINTS.indexOf(
      a as (typeof PRIORITY_CONSTRAINTS)[number],
    );
    const bPriority = PRIORITY_CONSTRAINTS.indexOf(
      b as (typeof PRIORITY_CONSTRAINTS)[number],
    );
    const aRank = aPriority === -1 ? PRIORITY_CONSTRAINTS.length : aPriority;
    const bRank = bPriority === -1 ? PRIORITY_CONSTRAINTS.length : bPriority;
    return aRank - bRank;
  });
}

function collectValidationErrors(
  validationErrors: ValidationError[],
  parentPath = '',
): FieldValidationError[] {
  const result: FieldValidationError[] = [];

  for (const error of validationErrors) {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    if (error.constraints) {
      for (const [, message] of sortConstraintEntries(error.constraints)) {
        result.push({ field, message });
      }
    }

    if (error.children && error.children.length > 0) {
      result.push(...collectValidationErrors(error.children, field));
    }
  }

  return result;
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: false,
    exceptionFactory: (validationErrors: ValidationError[]) => {
      const errors = collectValidationErrors(validationErrors);
      return new BadRequestException({
        message: 'Datos inválidos',
        errors,
      });
    },
  });
}

export function configureApp(app: INestApplication): void {
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(createValidationPipe());
  app.enableCors(corsOptions());
}
