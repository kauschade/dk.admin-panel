import type { ZodSchema } from 'zod';
import { ValidationError } from '@dk/errors';

/** Parse & validate with Zod; throws a 422 with field details on failure. */
export function parse<T>(schema: ZodSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError('Validation failed', result.error.flatten().fieldErrors);
  }
  return result.data;
}
