import { AppError } from '../utils/AppError.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(new AppError(400, issues[0]?.message || 'Validation failed', 'VALIDATION_ERROR', issues));
    }
    req.validatedBody = result.data;
    return next();
  };
}
