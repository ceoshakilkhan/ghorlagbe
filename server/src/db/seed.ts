import bcrypt from "bcryptjs";
import { pool } from "./pool.js";

type IdRow = { id: string };

const passwordHash = await bcrypt.hash("Test1234!", 10);
const db = await pool.connect();

const roleId = async (name: string) => {
  const result = await db.query<{ role_id: string }>(
    "SELECT role_id FROM roles WHERE name = $1",
    [name],
  );
  if (!result.rows[0]) throw new Error(`Missing role: ${name}`);
  return result.rows[0].role_id;
};

const userId = async (email: string) => {
  const result = await db.query<IdRow>(
    "SELECT user_id AS id FROM users WHERE email = $1",
    [email],
  );
  if (!result.rows[0]) throw new Error(`Missing seeded user: ${email}`);
  return result.rows[0].id;
};

const buildingId = async (name: string) => {
  const result = await db.query<IdRow>(
    "SELECT building_id AS id FROM buildings WHERE name = $1",
    [name],
  );
  if (!result.rows[0]) throw new Error(`Missing seeded building: ${name}`);
  return result.rows[0].id;
};

const apartmentId = async (building: string, unit: string) => {
  const result = await db.query<IdRow>(
    "SELECT a.apartment_id AS id FROM apartments a JOIN buildings b ON b.building_id = a.building_id WHERE b.name = $1 AND a.unit_number = $2",
    [building, unit],
  );
  if (!result.rows[0]) throw new Error(`Missing seeded apartment: ${building} ${unit}`);
  return result.rows[0].id;
};

const insertUser = async (index: number, role: string) => {
  const email = `${role.toLowerCase()}${index}@ghorlagbe.test`;
  const roleIdValue = await roleId(role);
  await db.query(
    `INSERT INTO users (name, email, phone, password_hash, role_id, date_of_birth, national_id, address, profile_photo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (email) DO NOTHING`,
    [
      `${role} Test User ${index}`,
      email,
      `+880170000${String(index).padStart(4, "0")}`,
      passwordHash,
      roleIdValue,
      `${1980 + (index % 20)}-${String((index % 12) + 1).padStart(2, "0")}-15`,
      `SEED-${role.toUpperCase()}-${String(index).padStart(3, "0")}`,
      `${index} GhorLagbe Test Street, Dhaka`,
      `https://i.pravatar.cc/150?u=${email}`,
    ],
  );
  return email;
};

const insertBuilding = async (index: number) => {
  const name = `GhorLagbe Seed Residence ${String(index).padStart(2, "0")}`;
  await db.query(
    `INSERT INTO buildings (name, address, city, total_floors, description)
     SELECT $1::varchar(160),$2::text,$3::varchar(100),$4::integer,$5::text
     WHERE NOT EXISTS (SELECT 1 FROM buildings WHERE name = $1::varchar(160))`,
    [
      name,
      `${index} Seed Avenue, Gulshan`,
      index % 2 ? "Dhaka" : "Chattogram",
      5 + (index % 6),
      `Seed property ${index} for testing the admin management workspace.`,
    ],
  );
  return name;
};

const insertApartment = async (building: string, index: number, tenant?: string) => {
  const buildingKey = await buildingId(building);
  const unit = `S${String(index).padStart(2, "0")}`;
  const tenantKey = tenant ? await userId(tenant) : null;
  await db.query(
    `INSERT INTO apartments (building_id, user_id, unit_number, floor, type, size, status, rent_amount, tag, description)
     SELECT $1::uuid,$2::uuid,$3::varchar(30),$4::integer,$5::varchar(50),$6::numeric,$7::varchar(20),$8::numeric,$9::varchar(20),$10::text
     WHERE NOT EXISTS (SELECT 1 FROM apartments WHERE building_id = $1::uuid AND unit_number = $3::varchar(30))`,
    [
      buildingKey,
      tenantKey,
      unit,
      Math.ceil(index / 2),
      index % 2 ? "2 bedroom" : "3 bedroom",
      850 + index * 12.5,
      tenantKey ? "occupied" : "available",
      28000 + index * 750,
      index % 2 ? "Bachelor" : "Family",
      `Seed apartment ${unit} with complete test listing details.`,
    ],
  );
  await db.query(
    "UPDATE apartments SET tag = $2 WHERE building_id = $1 AND unit_number = $3",
    [buildingKey, index % 2 ? "Bachelor" : "Family", unit],
  );
  return unit;
};

const insertApartmentImages = async (building: string, unit: string, index: number) => {
  const apartmentKey = await apartmentId(building, unit);
  const urls = [
    `https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=85&sig=${index}-1`,
    `https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=85&sig=${index}-2`,
    `https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=85&sig=${index}-3`,
  ];
  for (let imageIndex = 0; imageIndex < urls.length; imageIndex += 1) {
    await db.query(
      `INSERT INTO apartment_images (apartment_id, image_url, caption, sort_order)
       SELECT $1::uuid,$2::text,$3::varchar(160),$4::integer
       WHERE NOT EXISTS (
         SELECT 1 FROM apartment_images WHERE apartment_id = $1::uuid AND sort_order = $4::integer
       )`,
      [apartmentKey, urls[imageIndex], ["Exterior", "Living area", "Bedroom view"][imageIndex], imageIndex],
    );
  }
};

const insertAssignment = async (manager: string, building: string, apartment?: string) => {
  const managerKey = await userId(manager);
  const buildingKey = await buildingId(building);
  const apartmentKey = apartment ? await apartmentId(building, apartment) : null;
  await db.query(
    `INSERT INTO manager_assignments (user_id, building_id, apartment_id)
     SELECT $1::uuid,$2::uuid,$3::uuid WHERE NOT EXISTS (
       SELECT 1 FROM manager_assignments WHERE user_id = $1::uuid AND building_id = $2::uuid AND apartment_id IS NOT DISTINCT FROM $3::uuid
     )`,
    [managerKey, buildingKey, apartmentKey],
  );
};

const insertRentalAgreement = async (index: number, apartment: string, tenant: string, building: string) => {
  const apartmentKey = await apartmentId(building, apartment);
  const tenantKey = await userId(tenant);
  await db.query(
    `INSERT INTO rental_agreements (apartment_id, tenant_id, start_date, end_date, rent_amount, payment_day, status, notes)
     SELECT $1::uuid,$2::uuid,$3::date,$4::date,$5::numeric,$6::integer,$7::varchar(20),$8::text WHERE NOT EXISTS (
       SELECT 1 FROM rental_agreements WHERE notes = $8::text
     )`,
    [
      apartmentKey,
      tenantKey,
      `2025-${String((index % 12) + 1).padStart(2, "0")}-01`,
      index % 4 === 0 ? `2026-${String((index % 9) + 1).padStart(2, "0")}-28` : null,
      28000 + index * 750,
      5 + (index % 20),
      index % 4 === 0 ? "ended" : "active",
      `SEED-RENTAL-${String(index).padStart(3, "0")}`,
    ],
  );
};

const insertOwnerAgreement = async (index: number, apartment: string, owner: string, building: string) => {
  const apartmentKey = await apartmentId(building, apartment);
  const ownerKey = await userId(owner);
  await db.query(
    `INSERT INTO owner_agreements (user_id, apartment_id, start_date, end_date, rent_share_percent, terms, status)
     SELECT $1::uuid,$2::uuid,$3::date,$4::date,$5::numeric,$6::text,$7::varchar(20) WHERE NOT EXISTS (
       SELECT 1 FROM owner_agreements WHERE terms = $6::text
     )`,
    [
      ownerKey,
      apartmentKey,
      "2025-01-01",
      index % 5 === 0 ? "2026-12-31" : null,
      65 + (index % 20),
      `SEED-OWNER-${String(index).padStart(3, "0")}`,
      index % 5 === 0 ? "ended" : "active",
    ],
  );
};

const insertPayment = async (index: number, apartment: string, tenant: string, building: string) => {
  const apartmentKey = await apartmentId(building, apartment);
  const tenantKey = await userId(tenant);
  const reference = `SEED-PAYMENT-${String(index).padStart(3, "0")}`;
  await db.query(
    `INSERT INTO payments (user_id, apartment_id, payment_month, amount, payment_date, method, reference_no, status, note)
     SELECT $1::uuid,$2::uuid,$3::date,$4::numeric,$5::date,$6::varchar(30),$7::varchar(120),$8::varchar(20),$9::text WHERE NOT EXISTS (SELECT 1 FROM payments WHERE reference_no = $7::varchar(120))`,
    [
      tenantKey,
      apartmentKey,
      `2026-${String((index % 10) + 1).padStart(2, "0")}-01`,
      28000 + index * 750,
      `2026-${String((index % 10) + 1).padStart(2, "0")}-${String(5 + (index % 20)).padStart(2, "0")}`,
      index % 3 === 0 ? "bank" : "mobile banking",
      reference,
      index % 5 === 0 ? "pending" : "paid",
      `Seed rent payment ${index} for dashboard testing.`,
    ],
  );
};

const insertPayout = async (index: number, apartment: string, owner: string, building: string) => {
  const apartmentKey = await apartmentId(building, apartment);
  const ownerKey = await userId(owner);
  const reference = `SEED-PAYOUT-${String(index).padStart(3, "0")}`;
  await db.query(
    `INSERT INTO payouts (user_id, apartment_id, payout_month, amount, payout_date, method, reference_no, status, note)
     SELECT $1::uuid,$2::uuid,$3::date,$4::numeric,$5::date,$6::varchar(30),$7::varchar(120),$8::varchar(20),$9::text WHERE NOT EXISTS (SELECT 1 FROM payouts WHERE reference_no = $7::varchar(120))`,
    [
      ownerKey,
      apartmentKey,
      `2026-${String((index % 10) + 1).padStart(2, "0")}-01`,
      19000 + index * 450,
      `2026-${String((index % 10) + 1).padStart(2, "0")}-${String(10 + (index % 15)).padStart(2, "0")}`,
      "bank transfer",
      reference,
      index % 4 === 0 ? "pending" : "paid",
      `Seed owner payout ${index} for dashboard testing.`,
    ],
  );
};

try {
  await db.query("BEGIN");
  for (let index = 1; index <= 20; index += 1) {
    if (index === 1) await insertUser(index, "Admin");
    else if (index <= 4) await insertUser(index - 1, "Manager");
    else if (index <= 8) await insertUser(index - 4, "Owner");
    else await insertUser(index - 8, "Tenant");
  }

  const buildings: string[] = [];
  for (let index = 1; index <= 10; index += 1) buildings.push(await insertBuilding(index));

  const apartments: { building: string; unit: string; tenant?: string }[] = [];
  for (let index = 1; index <= 10; index += 1) {
    const tenant = `tenant${index}@ghorlagbe.test`;
    const firstUnit = await insertApartment(buildings[index - 1], index * 2 - 1, tenant);
    const secondUnit = await insertApartment(buildings[index - 1], index * 2);
    apartments.push({ building: buildings[index - 1], unit: firstUnit });
    apartments.push({ building: buildings[index - 1], unit: secondUnit });
    await insertApartmentImages(buildings[index - 1], firstUnit, index * 2 - 1);
    await insertApartmentImages(buildings[index - 1], secondUnit, index * 2);
  }

  await db.query("UPDATE apartments SET tag = 'Bachelor' WHERE unit_number = 'S02' AND status = 'available'");

  for (let index = 0; index < 10; index += 1) {
    await insertAssignment(`manager${(index % 3) + 1}@ghorlagbe.test`, buildings[index], index % 2 ? apartments[index * 2].unit : undefined);
    await insertRentalAgreement(index + 1, apartments[index * 2].unit, `tenant${index + 1}@ghorlagbe.test`, buildings[index]);
    await insertOwnerAgreement(index + 1, apartments[index * 2].unit, `owner${(index % 4) + 1}@ghorlagbe.test`, buildings[index]);
  }

  for (let index = 0; index < 20; index += 1) {
    const record = apartments[index];
    await insertPayment(index + 1, record.unit, `tenant${(index % 12) + 1}@ghorlagbe.test`, record.building);
    await insertPayout(index + 1, record.unit, `owner${(index % 4) + 1}@ghorlagbe.test`, record.building);
  }

  await db.query("COMMIT");
  console.log("Seed data is ready: 20 users, 10 buildings, 20 apartments, 10 assignments, 10 rental agreements, 10 owner agreements, 20 payments, and 20 payouts.");
  console.log("Admin login: admin1@ghorlagbe.test / Test1234!");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  db.release();
  await pool.end();
}
