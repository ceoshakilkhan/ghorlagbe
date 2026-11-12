import type { Request } from "express";

export type Role = "Admin" | "Manager" | "Owner" | "Tenant";
export type AuthUser = { id: string; name: string; email: string; role: Role };
export type AuthRequest = Request & { user?: AuthUser };
