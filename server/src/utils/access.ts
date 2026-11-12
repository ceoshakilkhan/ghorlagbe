import type { AuthUser } from "../types/auth.js";

type Resource =
  "building" | "apartment" | "payment" | "payout" | "rental" | "owner";

export function accessScope(
  user: AuthUser,
  resource: Resource,
  alias: string,
  parameter: string,
): string {
  if (user.role === "Admin") return `${parameter}::text IS NOT NULL`;
  if (user.role === "Manager") {
    if (resource === "building") {
      return `${alias}.building_id IN (SELECT building_id FROM manager_assignments WHERE user_id = ${parameter})`;
    }
    return `(${alias}.apartment_id IN (SELECT apartment_id FROM manager_assignments WHERE user_id = ${parameter} AND apartment_id IS NOT NULL)
      OR ${alias}.apartment_id IN (SELECT apartment_id FROM apartments WHERE building_id IN (SELECT building_id FROM manager_assignments WHERE user_id = ${parameter})))`;
  }
  if (user.role === "Owner") {
    if (resource === "building")
      return `EXISTS (SELECT 1 FROM apartments owned_a JOIN owner_agreements owned_oa ON owned_oa.apartment_id = owned_a.apartment_id WHERE owned_a.building_id = ${alias}.building_id AND owned_oa.user_id = ${parameter} AND owned_oa.status = 'active')`;
    if (resource === "owner" || resource === "payout")
      return `${alias}.user_id = ${parameter}`;
    if (resource === "payment" || resource === "rental")
      return `EXISTS (SELECT 1 FROM owner_agreements owned_oa WHERE owned_oa.apartment_id = ${alias}.apartment_id AND owned_oa.user_id = ${parameter} AND owned_oa.status = 'active')`;
    return `EXISTS (SELECT 1 FROM owner_agreements owned_oa WHERE owned_oa.apartment_id = ${alias}.apartment_id AND owned_oa.user_id = ${parameter} AND owned_oa.status = 'active')`;
  }
  if (resource === "rental") return `${alias}.tenant_id = ${parameter}`;
  if (resource === "payment") return `${alias}.user_id = ${parameter}`;
  return `EXISTS (SELECT 1 FROM rental_agreements tenant_ra WHERE tenant_ra.apartment_id = ${alias}.apartment_id AND tenant_ra.tenant_id = ${parameter} AND tenant_ra.status = 'active')`;
}

export function accessTable(
  resource:
    "building" | "apartment" | "rental" | "owner" | "payment" | "payout",
): string {
  const tables = {
    building: "buildings",
    apartment: "apartments",
    rental: "rental_agreements",
    owner: "owner_agreements",
    payment: "payments",
    payout: "payouts",
  };
  return tables[resource];
}
