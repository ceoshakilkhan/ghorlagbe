import type { NextFunction, Request, Response } from "express";

export type AsyncHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<void>;

export const asyncRoute =
  (handler: AsyncHandler) =>
  (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );

export const idParam = (req: Request, res: Response) => {
  const id = req.params.id;
  if (!isUuid(id)) {
    res.status(400).json({ error: "A valid UUID id is required." });
    return null;
  }
  return id;
};

export const required = (body: Record<string, unknown>, fields: string[]) => {
  const missing = fields.filter(
    (field) =>
      body[field] === undefined || body[field] === null || body[field] === "",
  );
  return missing.length
    ? `Missing required fields: ${missing.join(", ")}`
    : null;
};

export const numberValue = (value: unknown, field: string) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : `${field} must be a number.`;
};

export const page = (req: Request) => ({
  limit: Math.min(Math.max(Number(req.query.limit) || 20, 1), 100),
  offset: Math.max(Number(req.query.offset) || 0, 0),
});

export const sendDbError = (error: unknown, res: Response) => {
  const code = (error as { code?: string }).code;
  if (code === "23505")
    res
      .status(409)
      .json({ error: "A record with the same unique value already exists." });
  else if (code === "23503")
    res.status(400).json({ error: "A referenced record does not exist." });
  else if (code === "23514")
    res
      .status(400)
      .json({ error: "One or more values violate a database rule." });
  else throw error;
};
