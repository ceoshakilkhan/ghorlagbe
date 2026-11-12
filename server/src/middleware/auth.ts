import type { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import type { AuthRequest, Role } from "../types/auth.js";
import { config } from "../config/env.js";

export const authenticate = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  try {
    req.user = jwt.verify(token, config.jwtSecret) as AuthRequest["user"];
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired authentication token." });
  }
};

export const authorize =
  (...roles: Role[]) =>
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res
        .status(403)
        .json({ error: "You do not have permission to access this resource." });
      return;
    }
    next();
  };
