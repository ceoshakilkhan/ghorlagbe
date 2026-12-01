import { useEffect, useState } from "react";
import {
  Building2,
  CircleDollarSign,
  Home,
  LayoutDashboard,
  Link2,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  WalletCards,
} from "lucide-react";
import { api } from "../api";
import type {
  Building,
  ManagedApartment,
  ManagedUser,
  ManagerAssignment,
  Payment,
  Payout,
  RoleRecord,
  RentalAgreement,
  OwnerAgreement,
  Summary,
  User,
} from "../types";

type Tab =
  | "overview"
  | "buildings"
  | "apartments"
  | "users"
  | "payments"
  | "payouts"
  | "assignments"
  | "agreements";
type AdminData = {
  roles: RoleRecord[];
  buildings: Building[];
  apartments: ManagedApartment[];
  users: ManagedUser[];
  payments: Payment[];
  payouts: Payout[];
  assignments: ManagerAssignment[];
  rentalAgreements: RentalAgreement[];
  ownerAgreements: OwnerAgreement[];
};
type ReadOnlyData = {
  buildings: Building[];
  apartments: ManagedApartment[];
  payments: Payment[];
  payouts: Payout[];
  rentalAgreements: RentalAgreement[];
  ownerAgreements: OwnerAgreement[];
};
const emptyReadOnlyData: ReadOnlyData = {
  buildings: [],
  apartments: [],
  payments: [],
  payouts: [],
  rentalAgreements: [],
  ownerAgreements: [],
};
type Mutation = (path: string, body: object | FormData, label: string) => Promise<boolean>;
type Removal = (path: string, label: string) => Promise<void>;
type Update = (path: string, body: object, label: string) => Promise<boolean>;
type PhotoCategory = "Cover" | "Drawing room" | "Bedroom" | "Dining room" | "Other";
type PhotoFiles = Partial<Record<PhotoCategory, File>>;

const photoCategories: PhotoCategory[] = [
  "Cover",
  "Drawing room",
  "Bedroom",
  "Dining room",
  "Other",
];
const months = [
  ["01", "January"],
  ["02", "February"],
  ["03", "March"],
  ["04", "April"],
  ["05", "May"],
  ["06", "June"],
  ["07", "July"],
  ["08", "August"],
  ["09", "September"],
  ["10", "October"],
  ["11", "November"],
  ["12", "December"],
];

const emptyData: AdminData = {
  roles: [],
  buildings: [],
  apartments: [],
  users: [],
  payments: [],
  payouts: [],
  assignments: [],
  rentalAgreements: [],
  ownerAgreements: [],
};
const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={16} /> },
  { id: "buildings", label: "Buildings", icon: <Building2 size={16} /> },
  { id: "apartments", label: "Apartments", icon: <Home size={16} /> },
  { id: "users", label: "Users", icon: <UserCog size={16} /> },
  { id: "payments", label: "Payments", icon: <Receipt size={16} /> },
  { id: "payouts", label: "Payouts", icon: <WalletCards size={16} /> },
  { id: "assignments", label: "Assignments", icon: <Link2 size={16} /> },
  { id: "agreements", label: "User Agreements", icon: <ShieldCheck size={16} /> },
];

export function Dashboard({
  user,
  onLogout,
  onHome,
}: {
  user: User;
  onLogout: () => void;
  onHome: () => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [data, setData] = useState<AdminData>(emptyData);
  const [tab, setTab] = useState<Tab>("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [readOnlyData, setReadOnlyData] = useState<ReadOnlyData>(emptyReadOnlyData);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      if (user.role !== "Tenant") {
        const summaryResponse = await api<{ data: Summary }>(
          "/dashboard/summary",
        );
        setSummary(summaryResponse.data);
      }
      if (user.role === "Admin") {
        const [roles, buildings, apartments, users, payments, payouts, assignments, rentalAgreements, ownerAgreements] =
          await Promise.all([
            api<{ data: RoleRecord[] }>("/roles"),
            api<{ data: Building[] }>("/buildings?limit=100"),
            api<{ data: ManagedApartment[] }>("/apartments?limit=100"),
            api<{ data: ManagedUser[] }>("/users?limit=100"),
            api<{ data: Payment[] }>("/payments?limit=100"),
            api<{ data: Payout[] }>("/payouts?limit=100"),
            api<{ data: ManagerAssignment[] }>("/manager-assignments"),
            api<{ data: RentalAgreement[] }>("/rental-agreements?limit=100"),
            api<{ data: OwnerAgreement[] }>("/owner-agreements?limit=100"),
          ]);
        setData({
          roles: roles.data,
          buildings: buildings.data,
          apartments: apartments.data,
          users: users.data,
          payments: payments.data,
          payouts: payouts.data,
          assignments: assignments.data,
          rentalAgreements: rentalAgreements.data,
          ownerAgreements: ownerAgreements.data,
        });
      } else if (user.role === "Owner") {
        const [buildings, apartments, ownerPayments, payouts, agreements] =
          await Promise.all([
            api<{ data: Building[] }>("/buildings?limit=100"),
            api<{ data: ManagedApartment[] }>("/apartments?limit=100"),
            api<{ data: Payment[] }>("/payments?limit=100"),
            api<{ data: Payout[] }>("/payouts?limit=100"),
            api<{ data: OwnerAgreement[] }>("/owner-agreements?limit=100"),
          ]);
        setReadOnlyData({
          ...emptyReadOnlyData,
          buildings: buildings.data,
          apartments: apartments.data,
          payments: ownerPayments.data,
          payouts: payouts.data,
          ownerAgreements: agreements.data,
        });
      } else if (user.role === "Tenant") {
        const [apartments, tenantPayments, agreements] = await Promise.all([
          api<{ data: ManagedApartment[] }>("/apartments?limit=100"),
          api<{ data: Payment[] }>("/payments?limit=100"),
          api<{ data: RentalAgreement[] }>("/rental-agreements?limit=100"),
        ]);
        setReadOnlyData({
          ...emptyReadOnlyData,
          apartments: apartments.data,
          payments: tenantPayments.data,
          rentalAgreements: agreements.data,
        });
      }
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not load dashboard.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user.role]);

  const dashboardStats =
    user.role === "Tenant"
      ? [
          { label: "My apartments", value: readOnlyData.apartments.length, icon: <Home /> },
          { label: "Rental agreements", value: readOnlyData.rentalAgreements.length, icon: <ShieldCheck /> },
          { label: "Paid payments", value: readOnlyData.payments.filter((item) => item.status === "paid").length, icon: <Receipt /> },
          { label: "Pending payments", value: readOnlyData.payments.filter((item) => item.status === "pending").length, icon: <CircleDollarSign /> },
        ]
      : user.role === "Owner"
        ? [
            { label: "My properties", value: readOnlyData.buildings.length, icon: <Building2 /> },
            { label: "Apartments", value: readOnlyData.apartments.length, icon: <Home /> },
            { label: "Paid payments", value: readOnlyData.payments.filter((item) => item.status === "paid").length, icon: <Receipt /> },
            { label: "Pending payouts", value: readOnlyData.payouts.filter((item) => item.status === "pending").length, icon: <WalletCards /> },
          ]
        : [
            { label: "Properties", value: summary?.buildings ?? 0, icon: <Building2 /> },
            { label: "Apartments", value: summary?.apartments ?? 0, icon: <Home /> },
            { label: "Tenants", value: summary?.tenants ?? 0, icon: <Users /> },
            { label: "Pending payments", value: summary?.pendingPayments ?? 0, icon: <CircleDollarSign /> },
          ];

  const create: Mutation = async (path, body, label) => {
    try {
      await api(path, {
        method: "POST",
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
      setNotice(`${label[0].toUpperCase()}${label.slice(1)} created.`);
      await load();
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : `Could not create ${label}.`,
      );
      return false;
    }
  };

  const update: Update = async (path, body, label) => {
    try {
      await api(path, { method: "PATCH", body: JSON.stringify(body) });
      setNotice(`${label[0].toUpperCase()}${label.slice(1)} updated.`);
      await load();
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : `Could not update ${label}.`,
      );
      return false;
    }
  };

  const remove: Removal = async (path, label) => {
    if (!window.confirm(`Delete this ${label}? This cannot be undone.`)) return;
    try {
      await api(path, { method: "DELETE" });
      setNotice(`${label[0].toUpperCase()}${label.slice(1)} deleted.`);
      await load();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : `Could not delete ${label}.`,
      );
    }
  };

  return (
    <div className="dashboard-screen">
      <header className="dashboard-header">
        <a className="site-brand" href="#home" onClick={onHome}>
          <span className="brand-mark">G</span>Ghor<span>Lagbe</span>
        </a>
        <div className="dashboard-user">
          <span>
            {user.name} · {user.role}
          </span>
          <button className="button-ghost" onClick={onLogout}>
            Log out
          </button>
        </div>
      </header>
      <main className="dashboard-content">
        <button className="back-link" onClick={onHome}>
          ← Back to apartments
        </button>
        <div className="dashboard-heading">
          <div>
            <p className="eyebrow">
              {user.role === "Admin"
                ? "ADMIN MANAGEMENT CENTER"
                : "PRIVATE WORKSPACE"}
            </p>
            <h1>Welcome back, {user.name.split(" ")[0]}</h1>
            <p className="subtitle">
              Your access level: <strong>{user.role}</strong>
            </p>
          </div>
          <button
            className="button-outline refresh-button"
            onClick={() => void load()}
          >
            <RefreshCw size={15} /> {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        {error && <div className="public-error dashboard-alert">{error}</div>}
        {notice && <div className="dashboard-notice">{notice}</div>}
        <div className="dashboard-stats">
          {dashboardStats.map((stat) => (
            <Stat key={stat.label} {...stat} />
          ))}
        </div>
        {user.role === "Admin" ? (
          <AdminWorkspace
            tab={tab}
            setTab={setTab}
            data={data}
            create={create}
            update={update}
            remove={remove}
            refresh={load}
          />
        ) : user.role === "Owner" ? (
          <OwnerWorkspace data={readOnlyData} />
        ) : user.role === "Tenant" ? (
          <TenantWorkspace data={readOnlyData} />
        ) : (
          <div className="access-note">
            <ShieldCheck size={21} />
            <div>
              <strong>Role-based access is active</strong>
              <p>
                Your account can only access actions allowed for the{" "}
                <b>{user.role}</b> role.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function OwnerWorkspace({ data }: { data: ReadOnlyData }) {
  const paidCount = data.payments.filter((item) => item.status === "paid").length;
  const pendingPayouts = data.payouts.filter((item) => item.status === "pending");
  const pendingAmount = pendingPayouts.reduce((total, item) => total + Number(item.amount), 0);
  return (
    <section className="admin-workspace">
      <nav className="admin-tabs" aria-label="Owner sections">
        <button className="active" type="button"><LayoutDashboard size={16} />My property portfolio</button>
        <button type="button"><Receipt size={16} />Payments</button>
        <button type="button"><WalletCards size={16} />Payouts</button>
      </nav>
      <div className="role-overview-grid">
        <div className="overview-item"><small>Buildings</small><strong>{data.buildings.length}</strong></div>
        <div className="overview-item"><small>Apartments</small><strong>{data.apartments.length}</strong></div>
        <div className="overview-item"><small>Paid records</small><strong>{paidCount}</strong></div>
        <div className="overview-item"><small>Pending payout</small><strong>৳{pendingAmount.toLocaleString()}</strong></div>
      </div>
      <div className="role-panels-grid">
        <Panel title="My properties" description="Read-only access to properties linked to your owner agreements.">
          <Table headers={["Building", "Unit", "Rent", "Status"]} empty="No properties assigned.">
            {data.apartments.map((item) => <tr key={item.id}><td><strong>{item.building}</strong></td><td>{item.unitNumber}</td><td>৳{Number(item.rentAmount).toLocaleString()}</td><td><Status value={item.status} /></td></tr>)}
          </Table>
        </Panel>
        <Panel title="Owner agreements" description="Your active and historical ownership terms.">
          <Table headers={["Apartment", "Share", "Status", "Start"]} empty="No owner agreements found.">
            {data.ownerAgreements.map((item) => <tr key={item.agreement_id}><td>{item.apartment_id}</td><td>{item.rent_share_percent}%</td><td><Status value={item.status} /></td><td>{formatDate(item.start_date)}</td></tr>)}
          </Table>
        </Panel>
        <Panel title="Payout records" description="Payout history for your apartments.">
          <Table headers={["Apartment", "Month", "Amount", "Status"]} empty="No payouts found.">
            {data.payouts.map((item) => <tr key={item.id}><td>{item.apartment}</td><td>{formatMonth(item.payoutMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td></tr>)}
          </Table>
        </Panel>
      </div>
    </section>
  );
}

function TenantWorkspace({ data }: { data: ReadOnlyData }) {
  const paidCount = data.payments.filter((item) => item.status === "paid").length;
  const pendingCount = data.payments.filter((item) => item.status === "pending").length;
  return (
    <section className="admin-workspace">
      <nav className="admin-tabs" aria-label="Tenant sections">
        <button className="active" type="button"><LayoutDashboard size={16} />My rental</button>
        <button type="button"><Receipt size={16} />My payments</button>
      </nav>
      <div className="role-overview-grid">
        <div className="overview-item"><small>My apartments</small><strong>{data.apartments.length}</strong></div>
        <div className="overview-item"><small>Rental agreements</small><strong>{data.rentalAgreements.length}</strong></div>
        <div className="overview-item"><small>Paid payments</small><strong>{paidCount}</strong></div>
        <div className="overview-item"><small>Pending payments</small><strong>{pendingCount}</strong></div>
      </div>
      <div className="role-panels-grid">
        <Panel title="My apartment" description="Read-only details for your assigned residence.">
          <Table headers={["Building", "Unit", "Floor", "Rent", "Status"]} empty="No apartment assigned.">
            {data.apartments.map((item) => <tr key={item.id}><td><strong>{item.building}</strong></td><td>{item.unitNumber}</td><td>{item.floor}</td><td>৳{Number(item.rentAmount).toLocaleString()}</td><td><Status value={item.status} /></td></tr>)}
          </Table>
        </Panel>
        <Panel title="Rental agreement" description="Dates, rent, and payment terms for your lease.">
          <Table headers={["Apartment", "Rent", "Payment day", "Status", "Start"]} empty="No rental agreement found.">
            {data.rentalAgreements.map((item) => <tr key={item.agreement_id}><td>{item.apartment_id}</td><td>৳{Number(item.rent_amount).toLocaleString()}</td><td>{item.payment_day}</td><td><Status value={item.status} /></td><td>{formatDate(item.start_date)}</td></tr>)}
          </Table>
        </Panel>
        <Panel title="Payment history" description="Only your own payment records are visible.">
          <Table headers={["Apartment", "Month", "Amount", "Status"]} empty="No payments found.">
            {data.payments.map((item) => <tr key={item.id}><td>{item.apartment}</td><td>{formatMonth(item.paymentMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td></tr>)}
          </Table>
        </Panel>
      </div>
    </section>
  );
}

function AdminWorkspace({
  tab,
  setTab,
  data,
  create,
  update,
  remove,
  refresh,
}: {
  tab: Tab;
  setTab: (tab: Tab) => void;
  data: AdminData;
  create: Mutation;
  update: Update;
  remove: Removal;
  refresh: () => Promise<void>;
}) {
  return (
    <section className="admin-workspace">
      <nav className="admin-tabs" aria-label="Admin sections">
        {tabs.map((item) => (
          <button
            className={tab === item.id ? "active" : ""}
            key={item.id}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      {tab === "overview" && (
        <Overview data={data} onNavigate={setTab} />
      )}
      {tab === "buildings" && (
        <Buildings data={data} create={create} update={update} remove={remove} />
      )}
      {tab === "apartments" && (
        <Apartments
          data={data}
          create={create}
          update={update}
          remove={remove}
          refresh={refresh}
        />
      )}
      {tab === "users" && (
        <UsersPanel data={data} create={create} update={update} remove={remove} />
      )}
      {tab === "payments" && (
        <Payments data={data} create={create} update={update} remove={remove} />
      )}
      {tab === "payouts" && (
        <Payouts data={data} create={create} update={update} remove={remove} />
      )}
      {tab === "assignments" && (
        <Assignments data={data} create={create} update={update} remove={remove} />
      )}
      {tab === "agreements" && (
        <UserAgreementPanel data={data} create={create} remove={remove} />
      )}
    </section>
  );
}

function Overview({
  data,
  onNavigate,
}: {
  data: AdminData;
  onNavigate: (tab: Tab) => void;
}) {
  const items = [
    { label: "Buildings", value: data.buildings.length, tab: "buildings" as const },
    { label: "Apartments", value: data.apartments.length, tab: "apartments" as const },
    { label: "Users", value: data.users.length, tab: "users" as const },
    { label: "Payments", value: data.payments.length, tab: "payments" as const },
    { label: "Payouts", value: data.payouts.length, tab: "payouts" as const },
    { label: "Assignments", value: data.assignments.length, tab: "assignments" as const },
  ];
  return (
    <div className="admin-overview">
      <div className="admin-intro">
        <ShieldCheck />
        <div>
          <h2>Full system access</h2>
          <p>
            Manage properties, residents, finances, and staff assignments from
            one workspace.
          </p>
        </div>
      </div>
      <div className="overview-grid">
        {items.map((item) => (
          <button
            className="overview-item overview-shortcut"
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab)}
          >
            <small>{item.label}</small>
            <strong>{item.value}</strong>
            <span>View records</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="management-panel">
      <div className="panel-heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="management-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function FormGrid({
  children,
  onSubmit,
}: {
  children: React.ReactNode;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <form className="management-form" onSubmit={onSubmit}>
      {children}
      <button className="button-primary" type="submit">
        <Plus size={16} /> Create
      </button>
    </form>
  );
}

function Buildings({ data, create, update, remove }: { data: AdminData; create: Mutation; update: Update; remove: Removal }) {
  const [editing, setEditing] = useState<Building | null>(null);
  const [form, setForm] = useState({ name: "", address: "", city: "", totalFloors: "1", description: "" });
  return (
    <Panel title="Buildings" description="Create and remove properties in your portfolio.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/buildings", { ...form, totalFloors: Number(form.totalFloors) }, "building")) setForm({ name: "", address: "", city: "", totalFloors: "1", description: "" }); }}>
        <Field label="Name"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Address"><input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <Field label="City"><input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
        <Field label="Floors"><input required min="1" type="number" value={form.totalFloors} onChange={(e) => setForm({ ...form, totalFloors: e.target.value })} /></Field>
        <Field label="Description"><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      </FormGrid>
      <Table headers={["Building", "City", "Apartments", "Occupied", ""]} empty="No buildings created yet.">
        {data.buildings.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.address}</small></td><td>{item.city}</td><td>{item.apartments ?? 0}</td><td>{item.occupied ?? 0}</td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/buildings/${item.id}`, "building")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit building" values={{ name: editing.name, address: editing.address, city: editing.city, totalFloors: String(editing.totalFloors), description: editing.description || "" }} fields={[{ key: "name", label: "Name" }, { key: "address", label: "Address" }, { key: "city", label: "City" }, { key: "totalFloors", label: "Floors", type: "number" }, { key: "description", label: "Description" }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/buildings/${editing.id}`, { ...values, totalFloors: Number(values.totalFloors) }, "building")) setEditing(null); }} />}
    </Panel>
  );
}

function Apartments({
  data,
  create,
  update,
  remove,
  refresh,
}: {
  data: AdminData;
  create: Mutation;
  update: Update;
  remove: Removal;
  refresh: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<ManagedApartment | null>(null);
  const [form, setForm] = useState({ buildingId: "", unitNumber: "", floor: "1", type: "", rentAmount: "0", status: "available", tag: "Family" });
  const [selectedApartmentId, setSelectedApartmentId] = useState("");
  const [createPhotoFiles, setCreatePhotoFiles] = useState<PhotoFiles>({});
  const [existingPhotoFiles, setExistingPhotoFiles] = useState<PhotoFiles>({});
  const [photoError, setPhotoError] = useState("");
  const [uploadStatus, setUploadStatus] = useState("");
  const selectedApartment = data.apartments.find((item) => item.id === selectedApartmentId);
  const existingImages = selectedApartment?.images ?? [];
  const existingCategories = existingImages
    .map((image) => image.caption)
    .filter((caption): caption is PhotoCategory =>
      photoCategories.includes(caption as PhotoCategory),
    );

  const uploadPhotos = async () => {
    const selectedFiles = photoCategories.filter((category) => existingPhotoFiles[category]);
    if (!selectedApartmentId || !selectedFiles.length) {
      setUploadStatus("Select an apartment and at least one photo.");
      return;
    }
    if (
      existingImages.length + selectedFiles.length > 5 ||
      (!existingCategories.includes("Cover") && !selectedFiles.includes("Cover"))
    ) {
      setUploadStatus("Add one cover photo and keep the total to five photos or fewer.");
      return;
    }
    const body = new FormData();
    selectedFiles.forEach((category) => {
      const file = existingPhotoFiles[category];
      if (file) {
        body.append("photos", file);
        body.append("photoCategories", category);
      }
    });
    try {
      const response = await api<{ data: unknown[] }>(
        `/apartments/${selectedApartmentId}/images`,
        { method: "POST", body },
      );
      setUploadStatus(`${response.data.length} photos uploaded successfully.`);
      setExistingPhotoFiles({});
      await refresh();
    } catch (failure) {
      setUploadStatus(
        failure instanceof Error ? failure.message : "Photo upload failed.",
      );
    }
  };

  const createApartment = async (event: React.FormEvent) => {
    event.preventDefault();
    setPhotoError("");
    const selectedFiles = photoCategories.filter((category) => createPhotoFiles[category]);
    if (selectedFiles.length && !createPhotoFiles.Cover) {
      setPhotoError("Add a cover photo when you upload apartment photos.");
      return;
    }
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    selectedFiles.forEach((category) => {
      const file = createPhotoFiles[category];
      if (file) {
        body.append("photos", file);
        body.append("photoCategories", category);
      }
    });
    if (await create("/apartments", body, "apartment")) {
      setForm({ buildingId: "", unitNumber: "", floor: "1", type: "", rentAmount: "0", status: "available", tag: "Family" });
      setCreatePhotoFiles({});
    }
  };

  return (
    <Panel title="Apartments" description="Add units, set their rent, and remove units from any property.">
      <FormGrid onSubmit={createApartment}>
        <Field label="Building"><select required value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}><option value="">Select building</option>{data.buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Unit number"><input required value={form.unitNumber} onChange={(e) => setForm({ ...form, unitNumber: e.target.value })} /></Field>
        <Field label="Floor"><input required min="1" type="number" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} /></Field>
        <Field label="Type"><input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></Field>
        <Field label="Monthly rent"><input min="0" type="number" value={form.rentAmount} onChange={(e) => setForm({ ...form, rentAmount: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="available">Available</option><option value="occupied">Occupied</option></select></Field>
        <Field label="Resident tag"><select value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })}><option value="Bachelor">Bachelor</option><option value="Family">Family</option></select></Field>
        <div className="photo-upload-panel create-apartment-photos">
          <div>
            <h3>Apartment photos</h3>
            <p>Add up to five photos: one cover and up to four room photos. JPG, PNG, or WebP, maximum 8 MB each.</p>
          </div>
          <PhotoSlots
            idPrefix="new-apartment"
            files={createPhotoFiles}
            onChange={setCreatePhotoFiles}
          />
          {photoError && <p className="form-error">{photoError}</p>}
        </div>
      </FormGrid>
      <div className="photo-upload-panel">
        <div>
          <h3>Add photos to an existing apartment</h3>
          <p>Each apartment can have one photo per category and five photos total. Add a cover photo if it does not have one yet.</p>
        </div>
        <div className="photo-upload-controls">
          <Field label="Apartment"><select value={selectedApartmentId} onChange={(e) => { setSelectedApartmentId(e.target.value); setExistingPhotoFiles({}); setUploadStatus(""); }}><option value="">Select apartment</option>{data.apartments.map((item) => <option key={item.id} value={item.id}>{item.building} · {item.unitNumber}</option>)}</select></Field>
        </div>
        <PhotoSlots
          idPrefix="existing-apartment"
          files={existingPhotoFiles}
          onChange={setExistingPhotoFiles}
          disabledCategories={existingCategories}
          maxFiles={Math.max(0, 5 - existingImages.length)}
          disabled={!selectedApartment}
        />
        <button
          type="button"
          className="button-primary"
          disabled={!selectedApartment || !Object.keys(existingPhotoFiles).length}
          onClick={() => void uploadPhotos()}
        >
          Upload photos
        </button>
        {uploadStatus && <p className="upload-status">{uploadStatus}</p>}
      </div>
      <Table headers={["Unit", "Building", "Floor", "Rent", "Tag", "Status", ""]} empty="No apartments created yet.">
        {data.apartments.map((item) => <tr key={item.id}><td><strong>{item.unitNumber}</strong><small>{item.type || "Apartment"}</small></td><td>{item.building}</td><td>{item.floor}</td><td>৳{Number(item.rentAmount).toLocaleString()}</td><td><Status value={item.tag || "Family"} /></td><td><Status value={item.status} /></td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/apartments/${item.id}`, "apartment")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit apartment" values={{ buildingId: editing.buildingId, tenantId: editing.tenantId || "", unitNumber: editing.unitNumber, floor: String(editing.floor), type: editing.type || "", size: String(editing.size ?? ""), rentAmount: String(editing.rentAmount), status: editing.status, tag: editing.tag || "Family", description: editing.description || "" }} fields={[{ key: "buildingId", label: "Building", options: data.buildings.map((item) => item.id) }, { key: "tenantId", label: "Tenant", options: ["", ...data.users.filter((item) => item.role === "Tenant").map((item) => item.id)] }, { key: "unitNumber", label: "Unit number" }, { key: "floor", label: "Floor", type: "number" }, { key: "type", label: "Type" }, { key: "size", label: "Size", type: "number" }, { key: "rentAmount", label: "Monthly rent", type: "number" }, { key: "status", label: "Status", options: ["available", "occupied"] }, { key: "tag", label: "Resident tag", options: ["Bachelor", "Family"] }, { key: "description", label: "Description" }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/apartments/${editing.id}`, { ...values, tenantId: values.tenantId || null, floor: Number(values.floor), size: values.size ? Number(values.size) : null, rentAmount: Number(values.rentAmount) }, "apartment")) setEditing(null); }} />}
    </Panel>
  );
}

function PhotoSlots({
  idPrefix,
  files,
  onChange,
  disabledCategories = [],
  maxFiles = 5,
  disabled = false,
}: {
  idPrefix: string;
  files: PhotoFiles;
  onChange: (files: PhotoFiles) => void;
  disabledCategories?: PhotoCategory[];
  maxFiles?: number;
  disabled?: boolean;
}) {
  const selectedCount = Object.keys(files).length;
  return (
    <div className="apartment-photo-slots">
      {photoCategories.map((category) => {
        const id = `${idPrefix}-${category.toLowerCase().replace(/\s+/g, "-")}`;
        const file = files[category];
        const categoryDisabled =
          disabled ||
          disabledCategories.includes(category) ||
          (!file && selectedCount >= maxFiles);
        return (
          <div className={`photo-slot${category === "Cover" ? " photo-slot-cover" : ""}`} key={category}>
            <label htmlFor={id}>{category}{category === "Cover" ? " (cover)" : ""}</label>
            {disabledCategories.includes(category) ? (
              <span className="photo-slot-note">Already uploaded</span>
            ) : file ? (
              <div className="photo-slot-selected">
                <span title={file.name}>{file.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    const nextFiles = { ...files };
                    delete nextFiles[category];
                    onChange(nextFiles);
                  }}
                  aria-label={`Remove ${category} photo`}
                >
                  Remove
                </button>
              </div>
            ) : (
              <input
                id={id}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={categoryDisabled}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onChange({ ...files, [category]: file });
                  event.target.value = "";
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function UsersPanel({ data, create, update, remove }: { data: AdminData; create: Mutation; update: Update; remove: Removal }) {
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", roleId: "" });
  return (
    <Panel title="Users" description="Create staff and resident accounts, or remove accounts that are no longer active.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/users", form, "user")) setForm({ name: "", email: "", password: "", roleId: "" }); }}>
        <Field label="Full name"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email"><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Temporary password"><input required minLength={8} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Field label="Role"><select required value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}><option value="">Select role</option>{data.roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      </FormGrid>
      <Table headers={["User", "Email", "Role", ""]} empty="No users found.">
        {data.users.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td><Status value={item.role} /></td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/users/${item.id}`, "user")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit user" values={{ name: editing.name, email: editing.email, phone: editing.phone || "", address: editing.address || "", roleId: editing.roleId || "" }} fields={[{ key: "name", label: "Full name" }, { key: "email", label: "Email", type: "email" }, { key: "phone", label: "Phone" }, { key: "address", label: "Address" }, { key: "roleId", label: "Role", options: data.roles.map((item) => item.id) }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/users/${editing.id}`, values, "user")) setEditing(null); }} />}
    </Panel>
  );
}

function Payments({ data, create, update, remove }: { data: AdminData; create: Mutation; update: Update; remove: Removal }) {
  const [editing, setEditing] = useState<Payment | null>(null);
  const [form, setForm] = useState(() => newPaymentForm());
  const activeAgreements = data.rentalAgreements.filter((agreement) => agreement.status === "active");
  const selectedAgreement = activeAgreements.find((agreement) => agreement.agreement_id === form.agreementId);
  const tenant = data.users.find((item) => item.id === selectedAgreement?.tenant_id);
  const apartment = data.apartments.find((item) => item.id === selectedAgreement?.apartment_id);
  const setAgreement = (agreementId: string) => {
    const agreement = activeAgreements.find((item) => item.agreement_id === agreementId);
    setForm({
      ...form,
      agreementId,
      amount: agreement ? Number(agreement.rent_amount).toFixed(2) : "",
    });
  };
  return (
    <Panel title="Payments" description="Record rent payments and remove incorrect entries.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (!selectedAgreement) return; if (await create("/payments", { userId: selectedAgreement.tenant_id, apartmentId: selectedAgreement.apartment_id, paymentMonth: `${form.paymentYear}-${form.paymentMonth}-01`, amount: Number(form.amount), paymentDate: form.paymentDate || undefined, status: form.status }, "payment")) setForm(newPaymentForm()); }}>
        <Field label="Rental agreement"><select required value={form.agreementId} onChange={(e) => setAgreement(e.target.value)}><option value="">Select rental agreement</option>{activeAgreements.map((item) => { const itemTenant = data.users.find((user) => user.id === item.tenant_id); const itemApartment = data.apartments.find((unit) => unit.id === item.apartment_id); return <option key={item.agreement_id} value={item.agreement_id}>{item.agreement_id.slice(0, 8)} · {itemTenant?.name ?? "Tenant"} · {itemApartment ? `${itemApartment.building} · ${itemApartment.unitNumber}` : "Apartment"}</option>; })}</select></Field>
        <Field label="Tenant"><select disabled value={tenant?.id ?? ""}><option value="">Select agreement first</option>{tenant && <option value={tenant.id}>{tenant.name}</option>}</select></Field>
        <Field label="Apartment"><select disabled value={apartment?.id ?? ""}><option value="">Select agreement first</option>{apartment && <option value={apartment.id}>{apartment.building} · {apartment.unitNumber}</option>}</select></Field>
        <Field label="Payment month"><select required value={form.paymentMonth} onChange={(e) => setForm({ ...form, paymentMonth: e.target.value })}><option value="">Select month</option>{months.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Payment year"><input required type="number" min="2000" max="2100" step="1" value={form.paymentYear} onChange={(e) => setForm({ ...form, paymentYear: e.target.value })} /></Field>
        <Field label="Amount"><input required min="0.01" step="0.01" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /><small className="amount-hint">{selectedAgreement ? "Auto-filled from the selected rental agreement." : "Select a rental agreement to fill the rent amount."}</small></Field>
        <Field label="Payment date"><input type="date" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="paid">Paid</option><option value="pending">Pending</option><option value="overdue">Overdue</option></select></Field>
      </FormGrid>
      <Table headers={["Tenant", "Apartment", "Month", "Amount", "Status", ""]} empty="No payments found.">
        {data.payments.map((item) => <tr key={item.id}><td>{item.tenant}</td><td>{item.apartment}</td><td>{formatMonth(item.paymentMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/payments/${item.id}`, "payment")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit payment" values={{ paymentMonth: editing.paymentMonth.slice(0, 7), amount: String(editing.amount), paymentDate: editing.date?.slice(0, 10) || "", status: editing.status, method: editing.method || "", referenceNo: editing.referenceNo || "", note: editing.note || "" }} fields={[{ key: "paymentMonth", label: "Payment month", type: "month" }, { key: "amount", label: "Amount", type: "number" }, { key: "paymentDate", label: "Payment date", type: "date" }, { key: "status", label: "Status", options: ["pending", "paid", "failed", "refunded"] }, { key: "method", label: "Method" }, { key: "referenceNo", label: "Reference" }, { key: "note", label: "Note" }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/payments/${editing.id}`, { ...values, paymentMonth: `${values.paymentMonth}-01`, amount: Number(values.amount), paymentDate: values.paymentDate || null }, "payment")) setEditing(null); }} />}
    </Panel>
  );
}

function Payouts({ data, create, update, remove }: { data: AdminData; create: Mutation; update: Update; remove: Removal }) {
  const [editing, setEditing] = useState<Payout | null>(null);
  const [form, setForm] = useState(() => newPayoutForm());
  const activeAgreements = data.ownerAgreements.filter((agreement) => agreement.status === "active");
  const selectedAgreement = activeAgreements.find((agreement) => agreement.agreement_id === form.agreementId);
  const owner = data.users.find((item) => item.id === selectedAgreement?.user_id);
  const apartment = data.apartments.find((item) => item.id === selectedAgreement?.apartment_id);
  const setAgreement = (agreementId: string) => {
    const agreement = activeAgreements.find((item) => item.agreement_id === agreementId);
    const rentalAgreement = data.rentalAgreements.find(
      (item) => item.status === "active" && item.apartment_id === agreement?.apartment_id,
    );
    const unit = data.apartments.find((item) => item.id === agreement?.apartment_id);
    const rentAmount = Number(rentalAgreement?.rent_amount ?? unit?.rentAmount);
    setForm({
      ...form,
      agreementId,
      amount: agreement && Number.isFinite(rentAmount)
        ? ((rentAmount * Number(agreement.rent_share_percent)) / 100).toFixed(2)
        : "",
    });
  };
  return (
    <Panel title="Payouts" description="Track owner payouts and remove incorrect financial records.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (!selectedAgreement) return; if (await create("/payouts", { userId: selectedAgreement.user_id, apartmentId: selectedAgreement.apartment_id, payoutMonth: `${form.payoutYear}-${form.payoutMonth}-01`, amount: Number(form.amount), payoutDate: form.payoutDate || undefined, status: form.status }, "payout")) setForm(newPayoutForm()); }}>
        <Field label="Owner agreement"><select required value={form.agreementId} onChange={(e) => setAgreement(e.target.value)}><option value="">Select owner agreement</option>{activeAgreements.map((item) => { const itemOwner = data.users.find((user) => user.id === item.user_id); const itemApartment = data.apartments.find((unit) => unit.id === item.apartment_id); return <option key={item.agreement_id} value={item.agreement_id}>{item.agreement_id.slice(0, 8)} · {itemOwner?.name ?? "Owner"} · {itemApartment ? `${itemApartment.building} · ${itemApartment.unitNumber}` : "Apartment"}</option>; })}</select></Field>
        <Field label="Owner"><select disabled value={owner?.id ?? ""}><option value="">Select agreement first</option>{owner && <option value={owner.id}>{owner.name}</option>}</select></Field>
        <Field label="Apartment"><select disabled value={apartment?.id ?? ""}><option value="">Select agreement first</option>{apartment && <option value={apartment.id}>{apartment.building} · {apartment.unitNumber}</option>}</select></Field>
        <Field label="Payout month"><select required value={form.payoutMonth} onChange={(e) => setForm({ ...form, payoutMonth: e.target.value })}><option value="">Select month</option>{months.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Payout year"><input required type="number" min="2000" max="2100" step="1" value={form.payoutYear} onChange={(e) => setForm({ ...form, payoutYear: e.target.value })} /></Field>
        <Field label="Amount"><input required min="0.01" step="0.01" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /><small className="amount-hint">{selectedAgreement ? `Auto-calculated from active rent and the ${selectedAgreement.rent_share_percent}% owner share.` : "Select an owner agreement to calculate the payout."}</small></Field>
        <Field label="Payout date"><input type="date" value={form.payoutDate} onChange={(e) => setForm({ ...form, payoutDate: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="pending">Pending</option><option value="paid">Paid</option></select></Field>
      </FormGrid>
      <Table headers={["Owner", "Apartment", "Month", "Amount", "Status", ""]} empty="No payouts found.">
        {data.payouts.map((item) => <tr key={item.id}><td>{item.owner}</td><td>{item.apartment}</td><td>{formatMonth(item.payoutMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/payouts/${item.id}`, "payout")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit payout" values={{ payoutMonth: editing.payoutMonth.slice(0, 7), amount: String(editing.amount), payoutDate: editing.date?.slice(0, 10) || "", status: editing.status, method: editing.method || "", referenceNo: editing.referenceNo || "", note: editing.note || "" }} fields={[{ key: "payoutMonth", label: "Payout month", type: "month" }, { key: "amount", label: "Amount", type: "number" }, { key: "payoutDate", label: "Payout date", type: "date" }, { key: "status", label: "Status", options: ["pending", "paid", "failed", "cancelled"] }, { key: "method", label: "Method" }, { key: "referenceNo", label: "Reference" }, { key: "note", label: "Note" }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/payouts/${editing.id}`, { ...values, payoutMonth: `${values.payoutMonth}-01`, amount: Number(values.amount), payoutDate: values.payoutDate || null }, "payout")) setEditing(null); }} />}
    </Panel>
  );
}

function Assignments({ data, create, update, remove }: { data: AdminData; create: Mutation; update: Update; remove: Removal }) {
  const [editing, setEditing] = useState<ManagerAssignment | null>(null);
  const [form, setForm] = useState({ managerId: "", buildingId: "", apartmentId: "" });
  return (
    <Panel title="Manager assignments" description="Give managers access to a complete building or one specific apartment.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/manager-assignments", { ...form, apartmentId: form.apartmentId || undefined }, "assignment")) setForm({ managerId: "", buildingId: "", apartmentId: "" }); }}>
        <Field label="Manager"><select required value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}><option value="">Select manager</option>{data.users.filter((item) => item.role === "Manager").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Building"><select required value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}><option value="">Select building</option>{data.buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Apartment (optional)"><select value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: e.target.value })}><option value="">Entire building</option>{data.apartments.filter((item) => item.buildingId === form.buildingId).map((item) => <option key={item.id} value={item.id}>{item.unitNumber}</option>)}</select></Field>
      </FormGrid>
      <Table headers={["Manager", "Building", "Apartment", ""]} empty="No assignments found.">
        {data.assignments.map((item) => <tr key={item.id}><td>{item.manager}</td><td>{item.building}</td><td>{item.apartment || "Entire building"}</td><td><Actions onEdit={() => setEditing(item)} onDelete={() => void remove(`/manager-assignments/${item.id}`, "assignment")} /></td></tr>)}
      </Table>
      {editing && <EditDialog title="Edit manager assignment" values={{ managerId: editing.managerId, buildingId: editing.buildingId, apartmentId: editing.apartmentId || "" }} fields={[{ key: "managerId", label: "Manager", options: data.users.filter((item) => item.role === "Manager").map((item) => item.id) }, { key: "buildingId", label: "Building", options: data.buildings.map((item) => item.id) }, { key: "apartmentId", label: "Apartment", options: ["", ...data.apartments.filter((item) => item.buildingId === editing.buildingId).map((item) => item.id)] }]} onClose={() => setEditing(null)} onSave={async (values) => { if (await update(`/manager-assignments/${editing.id}`, { managerId: values.managerId, buildingId: values.buildingId, apartmentId: values.apartmentId || null }, "assignment")) setEditing(null); }} />}
    </Panel>
  );
}

function UserAgreementPanel({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
  const [kind, setKind] = useState<"rental" | "owner">("rental");
  const [form, setForm] = useState({ apartmentId: "", tenantId: "", userId: "", startDate: "", endDate: "", rentAmount: "", paymentDay: "5", rentSharePercent: "70", status: "active", notes: "", terms: "" });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (kind === "rental") {
      await create("/rental-agreements", { apartmentId: form.apartmentId, tenantId: form.tenantId, startDate: form.startDate, endDate: form.endDate || undefined, rentAmount: Number(form.rentAmount), paymentDay: Number(form.paymentDay), status: form.status, notes: form.notes }, "rental agreement");
    } else {
      await create("/owner-agreements", { apartmentId: form.apartmentId, userId: form.userId, startDate: form.startDate, endDate: form.endDate || undefined, rentSharePercent: Number(form.rentSharePercent), terms: form.terms, status: form.status }, "owner agreement");
    }
  };
  return <Panel title="User Agreements" description="Create or delete tenant rental and owner agreements. Agreements cannot be edited."><div className="agreement-kind-tabs"><button type="button" className={kind === "rental" ? "active" : ""} onClick={() => setKind("rental")}>Rental agreement</button><button type="button" className={kind === "owner" ? "active" : ""} onClick={() => setKind("owner")}>Owner agreement</button></div><FormGrid onSubmit={submit}><Field label="Apartment"><select required value={form.apartmentId} onChange={(event) => setForm({ ...form, apartmentId: event.target.value })}><option value="">Select apartment</option>{data.apartments.map((item) => <option key={item.id} value={item.id}>{item.building} · {item.unitNumber}</option>)}</select></Field>{kind === "rental" ? <><Field label="Tenant"><select required value={form.tenantId} onChange={(event) => setForm({ ...form, tenantId: event.target.value })}><option value="">Select tenant</option>{data.users.filter((item) => item.role === "Tenant").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Monthly rent"><input required type="number" min="1" value={form.rentAmount} onChange={(event) => setForm({ ...form, rentAmount: event.target.value })} /></Field><Field label="Payment day"><input required type="number" min="1" max="31" value={form.paymentDay} onChange={(event) => setForm({ ...form, paymentDay: event.target.value })} /></Field><Field label="Notes"><input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></Field></> : <><Field label="Owner"><select required value={form.userId} onChange={(event) => setForm({ ...form, userId: event.target.value })}><option value="">Select owner</option>{data.users.filter((item) => item.role === "Owner").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Owner share %"><input required type="number" min="0" max="100" value={form.rentSharePercent} onChange={(event) => setForm({ ...form, rentSharePercent: event.target.value })} /></Field><Field label="Terms"><input value={form.terms} onChange={(event) => setForm({ ...form, terms: event.target.value })} /></Field></>}<Field label="Start date"><input required type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></Field><Field label="End date"><input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} /></Field><Field label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="draft">Draft</option><option value="active">Active</option><option value="ended">Ended</option><option value="cancelled">Cancelled</option></select></Field></FormGrid>{kind === "rental" ? <Table headers={["Agreement", "Apartment", "Tenant", "Rent", "Status", ""]} empty="No rental agreements.">{data.rentalAgreements.map((item) => <tr key={item.agreement_id}><td>{item.agreement_id.slice(0, 8)}</td><td>{item.apartment_id}</td><td>{item.tenant_id}</td><td>৳{Number(item.rent_amount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Delete onClick={() => void remove(`/rental-agreements/${item.agreement_id}`, "rental agreement")} /></td></tr>)}</Table> : <Table headers={["Agreement", "Apartment", "Owner", "Share", "Status", ""]} empty="No owner agreements.">{data.ownerAgreements.map((item) => <tr key={item.agreement_id}><td>{item.agreement_id.slice(0, 8)}</td><td>{item.apartment_id}</td><td>{item.user_id}</td><td>{item.rent_share_percent}%</td><td><Status value={item.status} /></td><td><Delete onClick={() => void remove(`/owner-agreements/${item.agreement_id}`, "owner agreement")} /></td></tr>)}</Table>}</Panel>;
}

type EditField = { key: string; label: string; type?: string; options?: string[] };

function EditDialog({ title, values, fields, onClose, onSave }: { title: string; values: Record<string, string>; fields: EditField[]; onClose: () => void; onSave: (values: Record<string, string>) => Promise<void> }) {
  const [form, setForm] = useState(values);
  return <div className="modal-backdrop edit-modal-backdrop"><div className="edit-modal"><div className="edit-modal-heading"><h2>{title}</h2><button type="button" className="modal-close" onClick={onClose}>×</button></div><form onSubmit={async (event) => { event.preventDefault(); await onSave(form); }}><div className="edit-modal-grid">{fields.map((field) => <Field label={field.label} key={field.key}>{field.options ? <select value={form[field.key] || ""} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input type={field.type || "text"} value={form[field.key] || ""} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />}</Field>)}</div><div className="edit-modal-actions"><button type="button" className="button-ghost" onClick={onClose}>Cancel</button><button type="submit" className="button-primary">Save changes</button></div></form></div></div>;
}

function Actions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) { return <div className="table-actions"><button className="icon-edit" title="Edit" aria-label="Edit" onClick={onEdit}><Pencil size={15} /></button><Delete onClick={onDelete} /></div>; }

function Table({ headers, children }: { headers: string[]; empty: string; children: React.ReactNode }) {
  return <div className="table-wrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
function Delete({ onClick }: { onClick: () => void }) { return <button className="icon-danger" title="Delete" aria-label="Delete" onClick={onClick}><Trash2 size={15} /></button>; }
function Status({ value }: { value: string }) { return <span className={`status status-${value.toLowerCase()}`}>{value}</span>; }
function formatDate(value?: string) { return value ? new Date(value).toLocaleDateString() : "-"; }
function newPaymentForm() {
  const now = new Date();
  return {
    agreementId: "",
    paymentMonth: "",
    paymentYear: String(now.getFullYear()),
    amount: "",
    paymentDate: todayDate(),
    status: "paid",
  };
}
function newPayoutForm() {
  return {
    agreementId: "",
    payoutMonth: "",
    payoutYear: String(new Date().getFullYear()),
    amount: "",
    payoutDate: todayDate(),
    status: "pending",
  };
}
function todayDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function formatMonth(value?: string) {
  if (!value) return "-";
  const [year, month] = value.slice(0, 7).split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}
function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) { return <div className="dashboard-stat"><div>{icon}</div><small>{label}</small><strong>{value}</strong></div>; }
