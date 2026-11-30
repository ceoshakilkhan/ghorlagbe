export type Role = "Admin" | "Manager" | "Owner" | "Tenant";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type ApartmentImage = {
  id?: string;
  url: string;
  caption?: string;
};

export type ApartmentTag = "Bachelor" | "Family";

export type Apartment = {
  id: string;
  unitNumber: string;
  floor: number;
  type?: string;
  size?: number;
  rentAmount: number;
  description?: string;
  building: string;
  address: string;
  city: string;
  tag?: ApartmentTag;
  images?: ApartmentImage[];
};

export type Summary = {
  buildings: number;
  apartments: number;
  occupied: number;
  tenants: number;
  monthlyRevenue: number;
  pendingPayments: number;
  pendingPayoutAmount?: number;
};

export type RoleRecord = {
  id: string;
  name: Role;
  description?: string;
};

export type Building = {
  id: string;
  name: string;
  address: string;
  city: string;
  totalFloors: number;
  description?: string;
  apartments?: number;
  occupied?: number;
};

export type ManagedApartment = {
  id: string;
  buildingId: string;
  building?: string;
  tenantId?: string;
  unitNumber: string;
  floor: number;
  type?: string;
  size?: number;
  status: "available" | "occupied";
  rentAmount: number;
  tag: ApartmentTag;
  description?: string;
  images?: ApartmentImage[];
};

export type ManagedUser = User & {
  roleId: string;
  phone?: string;
  address?: string;
  createdAt?: string;
};

export type Payment = {
  id: string;
  tenantId: string;
  tenant: string;
  apartmentId: string;
  apartment: string;
  paymentMonth: string;
  amount: number;
  date?: string;
  method?: string;
  referenceNo?: string;
  status: string;
  note?: string;
};

export type Payout = {
  id: string;
  ownerId: string;
  owner: string;
  apartmentId: string;
  apartment: string;
  payoutMonth: string;
  amount: number;
  date?: string;
  method?: string;
  referenceNo?: string;
  status: string;
  note?: string;
};

export type ManagerAssignment = {
  id: string;
  managerId: string;
  manager: string;
  buildingId: string;
  building: string;
  apartmentId?: string;
  apartment?: string;
  assignedAt?: string;
};

export type RentalAgreement = {
  agreement_id: string;
  apartment_id: string;
  tenant_id: string;
  start_date: string;
  end_date?: string;
  rent_amount: number;
  payment_day: number;
  status: "draft" | "active" | "ended" | "cancelled";
  notes?: string;
};

export type OwnerAgreement = {
  agreement_id: string;
  apartment_id: string;
  user_id: string;
  start_date: string;
  end_date?: string;
  rent_share_percent: number;
  terms?: string;
  status: "draft" | "active" | "ended" | "cancelled";
};

export type AuthResponse = {
  data: {
    user: User;
    token: string;
  };
};
