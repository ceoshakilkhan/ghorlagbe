import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "./db/pool.js";
import { config } from "./config/env.js";
import { authenticate, authorize } from "./middleware/auth.js";
import type { AuthRequest, AuthUser, Role } from "./types/auth.js";
import {
  asyncRoute,
  idParam,
  isUuid,
  numberValue,
  page,
  required,
  sendDbError,
} from "./utils/http.js";
import { accessScope, accessTable } from "./utils/access.js";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const app = express();
const uploadsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });
const photoCategories = ["Cover", "Drawing room", "Bedroom", "Dining room", "Other"] as const;
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      callback(new Error("Only JPG, PNG, and WebP photos are allowed."));
      return;
    }
    callback(null, true);
  },
});

const removeUploadedFiles = async (files: Express.Multer.File[]) => {
  await Promise.all(
    files.map((file) =>
      fs.promises.rm(file.path, { force: true }).catch((error: unknown) => {
        console.error("Could not remove rejected apartment photo.", error);
      }),
    ),
  );
};

app.use("/uploads", express.static(uploadsDir));
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        config.clientUrls.includes(origin) ||
        /^https?:\/\/localhost:517[34]$/.test(origin)
      ) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS."));
    },
  }),
);
app.use(express.json({ limit: "1mb" }));

async function canManageResource(
  user: AuthUser,
  resource:
    "building" | "apartment" | "rental" | "owner" | "payment" | "payout",
  id: string,
) {
  if (user.role === "Admin") return true;
  const column = resource === "building" ? "building_id" : "apartment_id";
  const scope = accessScope(user, resource, "resource", "$2");
  const result = await pool.query(
    `SELECT 1 FROM ${accessTable(resource)} resource WHERE resource.${column} = $1 AND ${scope} LIMIT 1`,
    [id, user.id],
  );
  return Boolean(result.rowCount);
}

const publicApartmentQuery = asyncRoute(async (req, res) => {
  const search =
    typeof req.query.search === "string"
      ? `%${req.query.search.trim()}%`
      : null;
  const { rows } = await pool.query(
    `
    SELECT a.apartment_id AS id, a.unit_number AS "unitNumber", a.floor, a.type, a.size,
      a.rent_amount AS "rentAmount", a.description, b.building_id AS "buildingId",
      b.name AS building, b.address, b.city, a.tag AS tag,
      COALESCE(json_agg(json_build_object('id', ai.image_id, 'url', ai.image_url, 'caption', ai.caption) ORDER BY ai.sort_order)
        FILTER (WHERE ai.image_id IS NOT NULL), '[]'::json) AS images
    FROM apartments a JOIN buildings b ON b.building_id = a.building_id
      LEFT JOIN apartment_images ai ON ai.apartment_id = a.apartment_id
    WHERE a.status = 'available'
      AND ($1::text IS NULL OR b.name ILIKE $1 OR b.city ILIKE $1 OR a.unit_number ILIKE $1)
      AND ($2::text IS NULL OR a.tag = $2)
    GROUP BY a.apartment_id, b.building_id
    ORDER BY b.name, a.floor, a.unit_number
    LIMIT 100
  `,
    [search, typeof req.query.tag === "string" && ["Bachelor", "Family"].includes(req.query.tag) ? req.query.tag : null],
  );
  res.json({ data: rows });
});

app.get(
  "/api/health",
  asyncRoute(async (_req, res) => {
    const result = await pool.query("SELECT 1 AS connected");
    res.json({
      ok: true,
      database: result.rows[0].connected === 1,
      service: "ghorlagbe-api",
    });
  }),
);

app.post(
  "/api/auth/register",
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, ["name", "email", "password", "role"]);
    if (missing) {
      res.status(400).json({ error: missing });
      return;
    }
    if (!["Tenant", "Owner"].includes(String(body.role))) {
      res.status(400).json({
        error: "Public signup is limited to Tenant or Owner accounts.",
      });
      return;
    }
    if (typeof body.password !== "string" || body.password.length < 8) {
      res
        .status(400)
        .json({ error: "Password must be at least 8 characters." });
      return;
    }
    const email = String(body.email).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(body.password, 12);
    try {
      const role = await pool.query(
        "SELECT role_id FROM roles WHERE name = $1",
        [body.role],
      );
      const { rows } = await pool.query(
        `
      INSERT INTO users (name, email, password_hash, role_id)
      VALUES ($1, $2, $3, $4)
      RETURNING user_id AS id, name, email
    `,
        [body.name, email, passwordHash, role.rows[0].role_id],
      );
      const user = { ...rows[0], role: body.role as Role };
      const token = jwt.sign(user, config.jwtSecret, { expiresIn: "7d" });
      res.status(201).json({ data: { user, token } });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.post(
  "/api/auth/login",
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, ["email", "password"]);
    if (missing) {
      res.status(400).json({ error: missing });
      return;
    }
    const { rows } = await pool.query(
      `
    SELECT u.user_id AS id, u.name, u.email, u.password_hash AS "passwordHash", r.name AS role
    FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.email = lower($1)
  `,
      [body.email],
    );
    const account = rows[0] as
      (AuthUser & { passwordHash?: string }) | undefined;
    if (
      !account?.passwordHash ||
      !(await bcrypt.compare(String(body.password), account.passwordHash))
    ) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const user: AuthUser = {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role as Role,
    };
    const token = jwt.sign(user, config.jwtSecret, { expiresIn: "7d" });
    res.json({ data: { user, token } });
  }),
);

app.get(
  "/api/auth/me",
  authenticate,
  asyncRoute(async (req: AuthRequest, res) => {
    res.json({ data: req.user });
  }),
);

// Public website surface.
app.get("/api/apartments/public", publicApartmentQuery);
app.get(
  "/api/apartments/public/:id",
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const { rows } = await pool.query(
      `
      SELECT a.apartment_id AS id, a.unit_number AS "unitNumber", a.floor, a.type, a.size,
        a.status, a.rent_amount AS "rentAmount", a.description,
        b.building_id AS "buildingId", b.name AS building, b.address, b.city, a.tag AS tag,
        COALESCE(json_agg(json_build_object('id', ai.image_id, 'url', ai.image_url, 'caption', ai.caption) ORDER BY ai.sort_order)
          FILTER (WHERE ai.image_id IS NOT NULL), '[]'::json) AS images
      FROM apartments a JOIN buildings b ON b.building_id = a.building_id
        LEFT JOIN apartment_images ai ON ai.apartment_id = a.apartment_id
      WHERE a.apartment_id = $1 AND a.status = 'available'
      GROUP BY a.apartment_id, b.building_id
      `,
      [id],
    );
    if (!rows.length) {
      res.status(404).json({ error: "Apartment not found." });
      return;
    }
    res.json({ data: rows[0] });
  }),
);

// Everything below this point is protected by authentication and role checks.
app.use("/api", authenticate);

app.post(
  "/api/apartments/:id/images",
  authorize("Admin", "Manager"),
  upload.array("photos", 5),
  asyncRoute(async (req, res) => {
    const files = req.files as Express.Multer.File[] | undefined;
    const apartmentId = idParam(req, res);
    if (!apartmentId) {
      await removeUploadedFiles(files ?? []);
      return;
    }
    if (
      !(await canManageResource((req as AuthRequest).user!, "apartment", apartmentId))
    ) {
      await removeUploadedFiles(files ?? []);
      res.status(403).json({ error: "You cannot manage photos for this apartment." });
      return;
    }
    if (!files?.length) {
      res.status(400).json({ error: "Choose at least one JPG, PNG, or WebP photo." });
      return;
    }
    const rawCategories = req.body.photoCategories;
    const categories: unknown[] =
      typeof rawCategories === "string"
        ? [rawCategories]
        : Array.isArray(rawCategories)
          ? rawCategories
          : [];
    if (
      categories.length !== files.length ||
      categories.some(
        (category) =>
          typeof category !== "string" ||
          !photoCategories.includes(category as (typeof photoCategories)[number]),
      ) ||
      new Set(categories).size !== categories.length
    ) {
      await removeUploadedFiles(files);
      res.status(400).json({ error: "Choose one photo for each available photo category." });
      return;
    }
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT apartment_id FROM apartments WHERE apartment_id = $1 FOR UPDATE", [apartmentId]);
      const { rows: existingImages } = await db.query(
        "SELECT caption, sort_order AS \"sortOrder\" FROM apartment_images WHERE apartment_id = $1 ORDER BY sort_order",
        [apartmentId],
      );
      const existingCategories = existingImages
        .map((image) => image.caption)
        .filter((caption): caption is string => typeof caption === "string");
      if (existingImages.length + files.length > 5) {
        await db.query("ROLLBACK");
        await removeUploadedFiles(files);
        res.status(400).json({ error: "An apartment can have a maximum of five photos." });
        return;
      }
      if (
        categories.some((category) => existingCategories.includes(String(category))) ||
        (!existingCategories.includes("Cover") && !categories.includes("Cover"))
      ) {
        await db.query("ROLLBACK");
        await removeUploadedFiles(files);
        res.status(400).json({
          error: "Add one cover photo and use each photo category only once.",
        });
        return;
      }

      const coverIndex = categories.indexOf("Cover");
      if (coverIndex >= 0 && !existingCategories.includes("Cover")) {
        await db.query(
          "UPDATE apartment_images SET sort_order = sort_order + 1 WHERE apartment_id = $1",
          [apartmentId],
        );
      }
      const orderedFiles = files
        .map((file, index) => ({ file, category: String(categories[index]) }))
        .sort((left, right) => {
          if (left.category === "Cover") return -1;
          if (right.category === "Cover") return 1;
          return 0;
        });
      const inserted: unknown[] = [];
      let nextOrder =
        existingImages.length +
        (coverIndex >= 0 && !existingCategories.includes("Cover") ? 1 : 0);
      for (const { file, category } of orderedFiles) {
        const sortOrder = category === "Cover" ? 0 : nextOrder++;
        const { rows } = await db.query(
          `INSERT INTO apartment_images (apartment_id, image_url, caption, sort_order)
           VALUES ($1,$2,$3,$4)
           RETURNING image_id AS id, image_url AS url, caption, sort_order AS "sortOrder"`,
          [apartmentId, `/uploads/${file.filename}`, category, sortOrder],
        );
        inserted.push(rows[0]);
      }
      await db.query("COMMIT");
      res.status(201).json({ data: inserted });
    } catch (error) {
      await db.query("ROLLBACK");
      await removeUploadedFiles(files);
      sendDbError(error, res);
    } finally {
      db.release();
    }
  }),
);

app.delete(
  "/api/apartment-images/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const imageId = idParam(req, res);
    if (!imageId) return;
    const image = await pool.query(
      "SELECT image_id AS id, apartment_id AS \"apartmentId\", image_url AS \"imageUrl\" FROM apartment_images WHERE image_id = $1",
      [imageId],
    );
    if (!image.rows.length) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }
    if (
      !(await canManageResource((req as AuthRequest).user!, "apartment", image.rows[0].apartmentId))
    ) {
      res.status(403).json({ error: "You cannot manage photos for this apartment." });
      return;
    }
    await pool.query("DELETE FROM apartment_images WHERE image_id = $1", [imageId]);
    const filename = path.basename(String(image.rows[0].imageUrl));
    fs.unlink(path.join(uploadsDir, filename), () => undefined);
    res.status(204).send();
  }),
);

app.get(
  "/api/dashboard/summary",
  authorize("Admin", "Manager", "Owner"),
  asyncRoute(async (req: AuthRequest, res) => {
    const user = (req as AuthRequest).user!;
    const buildingScope = accessScope(user, "building", "b", "$1");
    const apartmentScope = accessScope(user, "apartment", "a", "$1");
    const paymentScope = accessScope(user, "payment", "p", "$1");
    const payoutScope = accessScope(user, "payout", "p", "$1");
    const tenantScope =
      user.role === "Admin"
        ? "TRUE"
        : `EXISTS (SELECT 1 FROM rental_agreements ra JOIN apartments ta ON ta.apartment_id = ra.apartment_id WHERE ra.tenant_id = u.user_id AND ${accessScope(user, "apartment", "ta", "$1")})`;
    const { rows } = await pool.query(
      `
    SELECT
      (SELECT count(*)::int FROM buildings b WHERE ${buildingScope}) AS buildings,
      (SELECT count(*)::int FROM apartments a WHERE ${apartmentScope}) AS apartments,
      (SELECT count(*)::int FROM apartments a WHERE a.status = 'occupied' AND ${apartmentScope}) AS occupied,
      (SELECT count(*)::int FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.name = 'Tenant' AND ${tenantScope}) AS tenants,
      (SELECT COALESCE(sum(amount), 0)::float FROM payments p WHERE p.status = 'paid' AND date_trunc('month', p.payment_month) = date_trunc('month', current_date) AND ${paymentScope}) AS "monthlyRevenue",
      (SELECT count(*)::int FROM payments p WHERE p.status = 'pending' AND ${paymentScope}) AS "pendingPayments",
      (SELECT COALESCE(sum(amount), 0)::float FROM payouts p WHERE p.status = 'pending' AND ${payoutScope}) AS "pendingPayoutAmount"
  `,
      [user.id],
    );
    res.json({ data: rows[0] });
  }),
);

app.get(
  "/api/roles",
  authorize("Admin"),
  asyncRoute(async (_req, res) => {
    const { rows } = await pool.query(
      "SELECT role_id AS id, name, description FROM roles ORDER BY name",
    );
    res.json({ data: rows });
  }),
);

app.get(
  "/api/users",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const { limit, offset } = page(req);
    const values: unknown[] = [limit, offset];
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const role = typeof req.query.role === "string" ? req.query.role : "";
    const filters: string[] = [];
    if (search) {
      values.push(`%${search}%`);
      filters.push(
        `(u.name ILIKE $${values.length} OR u.email ILIKE $${values.length})`,
      );
    }
    if (role) {
      values.push(role);
      filters.push(`r.name = $${values.length}`);
    }
    if (user.role === "Manager") {
      values.push(user.id);
      filters.push(
        `u.user_id IN (SELECT ra.tenant_id FROM rental_agreements ra WHERE ${accessScope(user, "rental", "ra", `$${values.length}`)})`,
      );
    }
    const { rows } = await pool.query(
      `
    SELECT u.user_id AS id, u.name, u.email, u.phone, u.address, u.profile_photo AS "profilePhoto",
      u.created_at AS "createdAt", r.role_id AS "roleId", r.name AS role
    FROM users u LEFT JOIN roles r ON r.role_id = u.role_id
    ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
    ORDER BY u.created_at DESC LIMIT $1 OFFSET $2
  `,
      values,
    );
    res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
  }),
);

app.post(
  "/api/users",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, ["name", "email", "password", "roleId"]);
    if (
      missing ||
      !isUuid(body.roleId) ||
      typeof body.password !== "string" ||
      body.password.length < 8
    ) {
      res
        .status(400)
        .json({ error: missing ?? "roleId must be a valid UUID." });
      return;
    }
    try {
      const { rows } = await pool.query(
        `
      INSERT INTO users (name, email, phone, password_hash, role_id, date_of_birth, national_id, address, profile_photo)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING user_id AS id, name, email, phone, role_id AS "roleId", date_of_birth AS "dateOfBirth", national_id AS "nationalId", address, profile_photo AS "profilePhoto", created_at AS "createdAt"
    `,
        [
          body.name,
          body.email,
          body.phone ?? null,
          await bcrypt.hash(body.password, 12),
          body.roleId,
          body.dateOfBirth ?? null,
          body.nationalId ?? null,
          body.address ?? null,
          body.profilePhoto ?? null,
        ],
      );
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);
app.get(
  "/api/users/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const id = idParam(req, res);
    if (!id) return;
    const scope =
      user.role === "Admin"
        ? "TRUE"
        : `EXISTS (SELECT 1 FROM rental_agreements ra WHERE ra.tenant_id = u.user_id AND ${accessScope(user, "rental", "ra", "$2")})`;
    const { rows } = await pool.query(
      `
    SELECT u.user_id AS id, u.name, u.email, u.phone, u.address, u.profile_photo AS "profilePhoto",
      u.date_of_birth AS "dateOfBirth", u.national_id AS "nationalId", u.created_at AS "createdAt",
      r.role_id AS "roleId", r.name AS role
    FROM users u LEFT JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = $1 AND ${scope}
  `,
      [id, user.id],
    );
    if (!rows.length) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ data: rows[0] });
  }),
);
app.patch(
  "/api/users/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const body = req.body as Record<string, unknown>;
    const allowed: Record<string, string> = {
      name: "name",
      email: "email",
      phone: "phone",
      passwordHash: "password_hash",
      roleId: "role_id",
      dateOfBirth: "date_of_birth",
      nationalId: "national_id",
      address: "address",
      profilePhoto: "profile_photo",
    };
    const fields = Object.keys(body).filter((key) => key in allowed);
    if (!fields.length) {
      res
        .status(400)
        .json({ error: "Provide at least one editable user field." });
      return;
    }
    if (fields.includes("roleId") && !isUuid(body.roleId)) {
      res.status(400).json({ error: "roleId must be a valid UUID." });
      return;
    }
    const values = fields.map((field) => body[field]);
    const set = fields
      .map((field, index) => `${allowed[field]} = $${index + 1}`)
      .join(", ");
    try {
      const { rows } = await pool.query(
        `UPDATE users SET ${set} WHERE user_id = $${values.length + 1} RETURNING user_id AS id, name, email, phone, role_id AS "roleId", date_of_birth AS "dateOfBirth", national_id AS "nationalId", address, profile_photo AS "profilePhoto", created_at AS "createdAt"`,
        [...values, id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      res.json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);
app.delete(
  "/api/users/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    try {
      const result = await pool.query("DELETE FROM users WHERE user_id = $1", [
        id,
      ]);
      if (!result.rowCount) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      res.status(204).send();
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.get(
  "/api/buildings",
  authorize("Admin", "Manager", "Owner"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const { limit, offset } = page(req);
    const search =
      typeof req.query.search === "string"
        ? `%${req.query.search.trim()}%`
        : null;
    const scope = accessScope(user, "building", "b", "$4");
    const { rows } = await pool.query(
      `
    SELECT b.building_id AS id, b.name, b.address, b.city, b.total_floors AS "totalFloors", b.description,
      b.created_at AS "createdAt", count(a.apartment_id)::int AS apartments,
      count(a.apartment_id) FILTER (WHERE a.status = 'occupied')::int AS occupied
    FROM buildings b LEFT JOIN apartments a ON a.building_id = b.building_id
    WHERE ($3::text IS NULL OR b.name ILIKE $3 OR b.city ILIKE $3 OR b.address ILIKE $3)
      AND ${scope}
    GROUP BY b.building_id ORDER BY b.created_at DESC LIMIT $1 OFFSET $2
  `,
      [limit, offset, search, user.id],
    );
    res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
  }),
);

app.get(
  "/api/buildings/:id",
  authorize("Admin", "Manager", "Owner"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const id = idParam(req, res);
    if (!id) return;
    const building = await pool.query(
      `SELECT building_id AS id, name, address, city, total_floors AS "totalFloors", description, created_at AS "createdAt" FROM buildings b WHERE building_id = $1 AND ${accessScope(user, "building", "b", "$2")}`,
      [id, user.id],
    );
    if (!building.rowCount) {
      res.status(404).json({ error: "Building not found." });
      return;
    }
    const apartments = await pool.query(
      'SELECT apartment_id AS id, unit_number AS "unitNumber", floor, type, size, status, rent_amount AS "rentAmount", user_id AS "tenantId", description FROM apartments WHERE building_id = $1 ORDER BY floor, unit_number',
      [id],
    );
    res.json({ data: { ...building.rows[0], apartments: apartments.rows } });
  }),
);

app.post(
  "/api/buildings",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, ["name", "address", "city"]);
    if (missing) {
      res.status(400).json({ error: missing });
      return;
    }
    const floors = numberValue(body.totalFloors ?? 1, "totalFloors");
    if (typeof floors === "string" || floors < 1) {
      res.status(400).json({
        error:
          typeof floors === "string"
            ? floors
            : "totalFloors must be at least 1.",
      });
      return;
    }
    try {
      const { rows } = await pool.query(
        'INSERT INTO buildings (name, address, city, total_floors, description) VALUES ($1,$2,$3,$4,$5) RETURNING building_id AS id, name, address, city, total_floors AS "totalFloors", description, created_at AS "createdAt"',
        [body.name, body.address, body.city, floors, body.description ?? null],
      );
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.patch(
  "/api/buildings/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    if (
      !(await canManageResource((req as AuthRequest).user!, "building", id))
    ) {
      res.status(403).json({ error: "You cannot manage this building." });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const allowed: Record<string, string> = {
      name: "name",
      address: "address",
      city: "city",
      totalFloors: "total_floors",
      description: "description",
    };
    const fields = Object.keys(body).filter((key) => key in allowed);
    if (!fields.length) {
      res
        .status(400)
        .json({ error: "Provide at least one editable building field." });
      return;
    }
    const values = fields.map((field) => body[field]);
    const set = fields
      .map((field, index) => `${allowed[field]} = $${index + 1}`)
      .join(", ");
    try {
      const { rows } = await pool.query(
        `UPDATE buildings SET ${set} WHERE building_id = $${values.length + 1} RETURNING building_id AS id, name, address, city, total_floors AS "totalFloors", description`,
        [...values, id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "Building not found." });
        return;
      }
      res.json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.delete(
  "/api/buildings/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const result = await pool.query(
      "DELETE FROM buildings WHERE building_id = $1",
      [id],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Building not found." });
      return;
    }
    res.status(204).send();
  }),
);

app.get(
  "/api/apartments",
  authorize("Admin", "Manager", "Owner", "Tenant"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const { limit, offset } = page(req);
    const values: unknown[] = [limit, offset];
    const filters: string[] = [];
    if (isUuid(req.query.buildingId)) {
      values.push(req.query.buildingId);
      filters.push(`a.building_id = $${values.length}`);
    }
    if (req.query.status === "available" || req.query.status === "occupied") {
      values.push(req.query.status);
      filters.push(`a.status = $${values.length}`);
    }
    values.push(user.id);
    filters.push(accessScope(user, "apartment", "a", `$${values.length}`));
    const { rows } = await pool.query(
      `
    SELECT a.apartment_id AS id, a.building_id AS "buildingId", b.name AS building,
      a.user_id AS "tenantId", a.unit_number AS "unitNumber", a.floor, a.type, a.size,
      a.status, a.rent_amount AS "rentAmount", a.tag, a.description,
      (SELECT COALESCE(json_agg(json_build_object(
        'id', ai.image_id, 'url', ai.image_url, 'caption', ai.caption
      ) ORDER BY ai.sort_order), '[]'::json)
       FROM apartment_images ai WHERE ai.apartment_id = a.apartment_id) AS images
    FROM apartments a JOIN buildings b ON b.building_id = a.building_id
    ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
    ORDER BY b.name, a.floor, a.unit_number LIMIT $1 OFFSET $2
  `,
      values,
    );
    res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
  }),
);

app.post(
  "/api/apartments",
  authorize("Admin"),
  upload.array("photos", 5),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const files = req.files as Express.Multer.File[] | undefined;
    const photoFiles = files ?? [];
    const rawCategories = body.photoCategories;
    const categories: unknown[] =
      typeof rawCategories === "string"
        ? [rawCategories]
        : Array.isArray(rawCategories)
          ? rawCategories
          : [];
    const missing = required(body, ["buildingId", "unitNumber"]);
    if (missing || !isUuid(body.buildingId)) {
      await removeUploadedFiles(photoFiles);
      res
        .status(400)
        .json({ error: missing ?? "buildingId must be a valid UUID." });
      return;
    }
    const rent = numberValue(body.rentAmount ?? 0, "rentAmount");
    if (typeof rent === "string" || rent < 0) {
      await removeUploadedFiles(photoFiles);
      res.status(400).json({
        error:
          typeof rent === "string" ? rent : "rentAmount cannot be negative.",
      });
      return;
    }
    if (
      categories.length !== photoFiles.length ||
      categories.some(
        (category) =>
          typeof category !== "string" ||
          !photoCategories.includes(category as (typeof photoCategories)[number]),
      ) ||
      new Set(categories).size !== categories.length ||
      (photoFiles.length > 0 && !categories.includes("Cover"))
    ) {
      await removeUploadedFiles(photoFiles);
      res.status(400).json({
        error: "Add one cover photo, then choose at most one photo for each category.",
      });
      return;
    }

    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const { rows } = await db.query(
        `
      INSERT INTO apartments (building_id, user_id, unit_number, floor, type, size, status, rent_amount, tag, description)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING apartment_id AS id, building_id AS "buildingId", user_id AS "tenantId", unit_number AS "unitNumber", floor, type, size, status, rent_amount AS "rentAmount", tag, description
    `,
        [
          body.buildingId,
          body.tenantId ?? null,
          body.unitNumber,
          body.floor ?? 1,
          body.type ?? null,
          body.size ?? null,
          body.status ?? "available",
          rent,
          ["Bachelor", "Family"].includes(String(body.tag)) ? body.tag : "Family",
          body.description ?? null,
        ],
      );
      const apartmentId = rows[0].id as string;
      const orderedFiles = photoFiles
        .map((file, index) => ({ file, category: String(categories[index]) }))
        .sort((left, right) => {
          if (left.category === "Cover") return -1;
          if (right.category === "Cover") return 1;
          return 0;
        });
      for (const [index, item] of orderedFiles.entries()) {
        await db.query(
          `INSERT INTO apartment_images (apartment_id, image_url, caption, sort_order)
           VALUES ($1,$2,$3,$4)`,
          [apartmentId, `/uploads/${item.file.filename}`, item.category, index],
        );
      }
      await db.query("COMMIT");
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      await db.query("ROLLBACK");
      await removeUploadedFiles(photoFiles);
      sendDbError(error, res);
    } finally {
      db.release();
    }
  }),
);

app.patch(
  "/api/apartments/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    if (
      !(await canManageResource((req as AuthRequest).user!, "apartment", id))
    ) {
      res.status(403).json({ error: "You cannot manage this apartment." });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const allowed: Record<string, string> = {
      tenantId: "user_id",
    buildingId: "building_id",
      unitNumber: "unit_number",
      floor: "floor",
      type: "type",
      size: "size",
      status: "status",
      rentAmount: "rent_amount",
      tag: "tag",
      description: "description",
    };
    const fields = Object.keys(body).filter((key) => key in allowed);
    if (!fields.length) {
      res
        .status(400)
        .json({ error: "Provide at least one editable apartment field." });
      return;
    }
    const values = fields.map((field) => body[field]);
    const set = fields
      .map((field, index) => `${allowed[field]} = $${index + 1}`)
      .join(", ");
    try {
      const { rows } = await pool.query(
        `UPDATE apartments SET ${set} WHERE apartment_id = $${values.length + 1} RETURNING apartment_id AS id, building_id AS "buildingId", user_id AS "tenantId", unit_number AS "unitNumber", floor, type, size, status, rent_amount AS "rentAmount", tag, description`,
        [...values, id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "Apartment not found." });
        return;
      }
      res.json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.delete(
  "/api/apartments/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const result = await pool.query(
      "DELETE FROM apartments WHERE apartment_id = $1",
      [id],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Apartment not found." });
      return;
    }
    res.status(204).send();
  }),
);

const agreementRoutes = [
  {
    path: "rental-agreements",
    table: "rental_agreements",
    id: "agreement_id",
    resource: "rental" as const,
    fields: [
      "apartmentId",
      "tenantId",
      "startDate",
      "endDate",
      "rentAmount",
      "paymentDay",
      "status",
      "notes",
    ],
  },
  {
    path: "owner-agreements",
    table: "owner_agreements",
    id: "agreement_id",
    resource: "owner" as const,
    fields: [
      "apartmentId",
      "userId",
      "startDate",
      "endDate",
      "rentSharePercent",
      "terms",
      "status",
    ],
  },
] as const;
for (const route of agreementRoutes) {
  app.get(
    `/api/${route.path}`,
    authorize(
      ...((route.resource === "owner"
        ? ["Admin", "Manager", "Owner"]
        : ["Admin", "Manager", "Owner", "Tenant"]) as Role[]),
    ),
    asyncRoute(async (req, res) => {
      const user = (req as AuthRequest).user!;
      const { limit, offset } = page(req);
      const scope = accessScope(user, route.resource, "agreement", "$3");
      const { rows } = await pool.query(
        `SELECT * FROM ${route.table} agreement WHERE ${scope} ORDER BY start_date DESC LIMIT $1 OFFSET $2`,
        [limit, offset, user.id],
      );
      res.json({
        data: rows,
        pagination: { limit, offset, count: rows.length },
      });
    }),
  );
  app.get(
    `/api/${route.path}/:id`,
    authorize(
      ...((route.resource === "owner"
        ? ["Admin", "Manager", "Owner"]
        : ["Admin", "Manager", "Owner", "Tenant"]) as Role[]),
    ),
    asyncRoute(async (req, res) => {
      const user = (req as AuthRequest).user!;
      const id = idParam(req, res);
      if (!id) return;
      const { rows } = await pool.query(
        `SELECT * FROM ${route.table} agreement WHERE ${route.id} = $1 AND ${accessScope(user, route.resource, "agreement", "$2")}`,
        [id, user.id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "Agreement not found." });
        return;
      }
      res.json({ data: rows[0] });
    }),
  );
  app.post(
    `/api/${route.path}`,
    authorize("Admin", "Manager"),
    asyncRoute(async (req, res) => {
      const body = req.body as Record<string, unknown>;
      if (
        typeof body.apartmentId !== "string" ||
        !(await canManageResource(
          (req as AuthRequest).user!,
          route.resource,
          body.apartmentId,
        ))
      ) {
        res.status(403).json({
          error: "You cannot manage an agreement for this apartment.",
        });
        return;
      }
      const fields = route.fields.filter((field) => body[field] !== undefined);
      if (!fields.length) {
        res.status(400).json({ error: "Provide agreement fields." });
        return;
      }
      const columns = fields.map((field) =>
        field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
      );
      const values = fields.map((field) => body[field]);
      try {
        const { rows } = await pool.query(
          `INSERT INTO ${route.table} (${columns.join(", ")}) VALUES (${values.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
          values,
        );
        res.status(201).json({ data: rows[0] });
      } catch (error) {
        sendDbError(error, res);
      }
    }),
  );
  app.patch(
    `/api/${route.path}/:id`,
    authorize("Admin", "Manager"),
    asyncRoute(async (req, res) => {
      const id = idParam(req, res);
      if (!id) return;
      const body = req.body as Record<string, unknown>;
      const current = await pool.query(
        `SELECT apartment_id FROM ${route.table} WHERE ${route.id} = $1`,
        [id],
      );
      if (
        !current.rows.length ||
        !(await canManageResource(
          (req as AuthRequest).user!,
          route.resource,
          current.rows[0].apartment_id,
        ))
      ) {
        res.status(403).json({ error: "You cannot manage this agreement." });
        return;
      }
      const fields = route.fields.filter((field) => body[field] !== undefined);
      if (!fields.length) {
        res
          .status(400)
          .json({ error: "Provide at least one editable agreement field." });
        return;
      }
      const values = fields.map((field) => body[field]);
      const set = fields
        .map(
          (field, i) =>
            `${field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)} = $${i + 1}`,
        )
        .join(", ");
      try {
        const { rows } = await pool.query(
          `UPDATE ${route.table} SET ${set} WHERE ${route.id} = $${values.length + 1} RETURNING *`,
          [...values, id],
        );
        if (!rows.length) {
          res.status(404).json({ error: "Agreement not found." });
          return;
        }
        res.json({ data: rows[0] });
      } catch (error) {
        sendDbError(error, res);
      }
    }),
  );
  app.delete(
    `/api/${route.path}/:id`,
    authorize("Admin"),
    asyncRoute(async (req, res) => {
      const id = idParam(req, res);
      if (!id) return;
      const result = await pool.query(
        `DELETE FROM ${route.table} WHERE ${route.id} = $1`,
        [id],
      );
      if (!result.rowCount) {
        res.status(404).json({ error: "Agreement not found." });
        return;
      }
      res.status(204).send();
    }),
  );
}

app.get(
  "/api/payments",
  authorize("Admin", "Manager", "Owner", "Tenant"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const { limit, offset } = page(req);
    const values: unknown[] = [limit, offset];
    const filters: string[] = [];
    if (req.query.status) {
      values.push(req.query.status);
      filters.push(`p.status = $${values.length}`);
    }
    if (isUuid(req.query.apartmentId)) {
      values.push(req.query.apartmentId);
      filters.push(`p.apartment_id = $${values.length}`);
    }
    values.push(user.id);
    filters.push(accessScope(user, "payment", "p", `$${values.length}`));
    const { rows } = await pool.query(
      `
    SELECT p.payment_id AS id, p.user_id AS "tenantId", u.name AS tenant, p.apartment_id AS "apartmentId",
      a.unit_number AS apartment, p.payment_month AS "paymentMonth", p.amount::float, p.payment_date AS date,
      p.method, p.reference_no AS "referenceNo", p.status, p.note
    FROM payments p JOIN users u ON u.user_id = p.user_id JOIN apartments a ON a.apartment_id = p.apartment_id
    ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
    ORDER BY COALESCE(p.payment_date, p.payment_month) DESC LIMIT $1 OFFSET $2
  `,
      values,
    );
    res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
  }),
);

app.post(
  "/api/payments",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, [
      "userId",
      "apartmentId",
      "paymentMonth",
      "amount",
    ]);
    if (missing || !isUuid(body.userId) || !isUuid(body.apartmentId)) {
      res.status(400).json({
        error: missing ?? "userId and apartmentId must be valid UUIDs.",
      });
      return;
    }
    if (
      !(await canManageResource(
        (req as AuthRequest).user!,
        "payment",
        body.apartmentId,
      ))
    ) {
      res
        .status(403)
        .json({ error: "You cannot record payment for this apartment." });
      return;
    }
    const amount = numberValue(body.amount, "amount");
    if (typeof amount === "string" || amount <= 0) {
      res.status(400).json({
        error:
          typeof amount === "string"
            ? amount
            : "amount must be greater than zero.",
      });
      return;
    }
    try {
      const { rows } = await pool.query(
        "INSERT INTO payments (user_id, apartment_id, payment_month, amount, payment_date, method, reference_no, status, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
        [
          body.userId,
          body.apartmentId,
          body.paymentMonth,
          amount,
          body.paymentDate ?? null,
          body.method ?? null,
          body.referenceNo ?? null,
          body.status ?? "paid",
          body.note ?? null,
        ],
      );
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.patch(
  "/api/payments/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const body = req.body as Record<string, unknown>;
    const current = await pool.query(
      "SELECT apartment_id FROM payments WHERE payment_id = $1",
      [id],
    );
    if (
      !current.rows.length ||
      !(await canManageResource(
        (req as AuthRequest).user!,
        "payment",
        current.rows[0].apartment_id,
      ))
    ) {
      res.status(403).json({ error: "You cannot manage this payment." });
      return;
    }
    const allowed: Record<string, string> = {
      paymentMonth: "payment_month",
      amount: "amount",
      paymentDate: "payment_date",
      method: "method",
      referenceNo: "reference_no",
      status: "status",
      note: "note",
    };
    const fields = Object.keys(body).filter((key) => key in allowed);
    if (!fields.length) {
      res
        .status(400)
        .json({ error: "Provide at least one editable payment field." });
      return;
    }
    const values = fields.map((field) => body[field]);
    const set = fields
      .map((field, i) => `${allowed[field]} = $${i + 1}`)
      .join(", ");
    try {
      const { rows } = await pool.query(
        `UPDATE payments SET ${set} WHERE payment_id = $${values.length + 1} RETURNING *`,
        [...values, id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "Payment not found." });
        return;
      }
      res.json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.delete(
  "/api/payments/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const result = await pool.query(
      "DELETE FROM payments WHERE payment_id = $1",
      [id],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Payment not found." });
      return;
    }
    res.status(204).send();
  }),
);

app.get(
  "/api/payouts",
  authorize("Admin", "Manager", "Owner"),
  asyncRoute(async (req, res) => {
    const user = (req as AuthRequest).user!;
    const { limit, offset } = page(req);
    const scope = accessScope(user, "payout", "p", "$3");
    const { rows } = await pool.query(
      `
    SELECT p.payout_id AS id, p.user_id AS "ownerId", u.name AS owner, p.apartment_id AS "apartmentId",
      a.unit_number AS apartment, p.payout_month AS "payoutMonth", p.amount::float, p.payout_date AS date,
      p.method, p.reference_no AS "referenceNo", p.status, p.note
    FROM payouts p JOIN users u ON u.user_id = p.user_id JOIN apartments a ON a.apartment_id = p.apartment_id
    WHERE ${scope}
    ORDER BY COALESCE(p.payout_date, p.payout_month) DESC LIMIT $1 OFFSET $2
  `,
      [limit, offset, user.id],
    );
    res.json({ data: rows, pagination: { limit, offset, count: rows.length } });
  }),
);

app.post(
  "/api/payouts",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, [
      "userId",
      "apartmentId",
      "payoutMonth",
      "amount",
    ]);
    if (missing || !isUuid(body.userId) || !isUuid(body.apartmentId)) {
      res.status(400).json({
        error: missing ?? "userId and apartmentId must be valid UUIDs.",
      });
      return;
    }
    if (
      !(await canManageResource(
        (req as AuthRequest).user!,
        "payout",
        body.apartmentId,
      ))
    ) {
      res
        .status(403)
        .json({ error: "You cannot record a payout for this apartment." });
      return;
    }
    const amount = numberValue(body.amount, "amount");
    if (typeof amount === "string" || amount <= 0) {
      res.status(400).json({
        error:
          typeof amount === "string"
            ? amount
            : "amount must be greater than zero.",
      });
      return;
    }
    try {
      const { rows } = await pool.query(
        "INSERT INTO payouts (user_id, apartment_id, payout_month, amount, payout_date, method, reference_no, status, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
        [
          body.userId,
          body.apartmentId,
          body.payoutMonth,
          amount,
          body.payoutDate ?? null,
          body.method ?? null,
          body.referenceNo ?? null,
          body.status ?? "pending",
          body.note ?? null,
        ],
      );
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.patch(
  "/api/payouts/:id",
  authorize("Admin", "Manager"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const body = req.body as Record<string, unknown>;
    const current = await pool.query(
      "SELECT apartment_id FROM payouts WHERE payout_id = $1",
      [id],
    );
    if (
      !current.rows.length ||
      !(await canManageResource(
        (req as AuthRequest).user!,
        "payout",
        current.rows[0].apartment_id,
      ))
    ) {
      res.status(403).json({ error: "You cannot manage this payout." });
      return;
    }
    const allowed: Record<string, string> = {
      payoutMonth: "payout_month",
      amount: "amount",
      payoutDate: "payout_date",
      method: "method",
      referenceNo: "reference_no",
      status: "status",
      note: "note",
    };
    const fields = Object.keys(body).filter((key) => key in allowed);
    if (!fields.length) {
      res
        .status(400)
        .json({ error: "Provide at least one editable payout field." });
      return;
    }
    const values = fields.map((field) => body[field]);
    const set = fields
      .map((field, i) => `${allowed[field]} = $${i + 1}`)
      .join(", ");
    try {
      const { rows } = await pool.query(
        `UPDATE payouts SET ${set} WHERE payout_id = $${values.length + 1} RETURNING *`,
        [...values, id],
      );
      if (!rows.length) {
        res.status(404).json({ error: "Payout not found." });
        return;
      }
      res.json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.delete(
  "/api/payouts/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const result = await pool.query(
      "DELETE FROM payouts WHERE payout_id = $1",
      [id],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Payout not found." });
      return;
    }
    res.status(204).send();
  }),
);

app.get(
  "/api/manager-assignments",
  authorize("Admin", "Manager"),
  asyncRoute(async (_req, res) => {
    const { rows } = await pool.query(`
    SELECT ma.assignment_id AS id, ma.user_id AS "managerId", u.name AS manager,
      ma.building_id AS "buildingId", b.name AS building, ma.apartment_id AS "apartmentId",
      a.unit_number AS apartment, ma.assigned_at AS "assignedAt"
    FROM manager_assignments ma JOIN users u ON u.user_id = ma.user_id
    JOIN buildings b ON b.building_id = ma.building_id LEFT JOIN apartments a ON a.apartment_id = ma.apartment_id
    ORDER BY ma.assigned_at DESC
  `);
    res.json({ data: rows });
  }),
);

app.post(
  "/api/manager-assignments",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const missing = required(body, ["managerId", "buildingId"]);
    if (missing || !isUuid(body.managerId) || !isUuid(body.buildingId)) {
      res.status(400).json({
        error: missing ?? "managerId and buildingId must be valid UUIDs.",
      });
      return;
    }
    try {
      const { rows } = await pool.query(
        'INSERT INTO manager_assignments (user_id, building_id, apartment_id) VALUES ($1,$2,$3) RETURNING assignment_id AS id, user_id AS "managerId", building_id AS "buildingId", apartment_id AS "apartmentId", assigned_at AS "assignedAt"',
        [body.managerId, body.buildingId, body.apartmentId ?? null],
      );
      res.status(201).json({ data: rows[0] });
    } catch (error) {
      sendDbError(error, res);
    }
  }),
);

app.patch(
  "/api/manager-assignments/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const body = req.body as Record<string, unknown>;
    const fields: Record<string, string> = {
      managerId: "user_id",
      buildingId: "building_id",
      apartmentId: "apartment_id",
    };
    const keys = Object.keys(body).filter((key) => key in fields);
    if (!keys.length) {
      res.status(400).json({ error: "Provide at least one editable assignment field." });
      return;
    }
    const values = keys.map((key) => body[key]);
    const set = keys.map((key, index) => `${fields[key]} = $${index + 1}`).join(", ");
    const { rows } = await pool.query(
      `UPDATE manager_assignments SET ${set} WHERE assignment_id = $${values.length + 1} RETURNING assignment_id AS id, user_id AS "managerId", building_id AS "buildingId", apartment_id AS "apartmentId", assigned_at AS "assignedAt"`,
      [...values, id],
    );
    if (!rows.length) {
      res.status(404).json({ error: "Manager assignment not found." });
      return;
    }
    res.json({ data: rows[0] });
  }),
);

app.delete(
  "/api/manager-assignments/:id",
  authorize("Admin"),
  asyncRoute(async (req, res) => {
    const id = idParam(req, res);
    if (!id) return;
    const result = await pool.query(
      "DELETE FROM manager_assignments WHERE assignment_id = $1",
      [id],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Manager assignment not found." });
      return;
    }
    res.status(204).send();
  }),
);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  if (error instanceof multer.MulterError) {
    res.status(400).json({
      error:
        error.code === "LIMIT_FILE_COUNT"
          ? "An apartment can have a maximum of five photos."
          : error.message,
    });
    return;
  }
  if (
    error instanceof Error &&
    error.message === "Only JPG, PNG, and WebP photos are allowed."
  ) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (!res.headersSent)
    res.status(500).json({ error: "Internal server error" });
});

app.listen(config.port, () =>
  console.log(`GhorLagbe API listening on http://localhost:${config.port}`),
);
