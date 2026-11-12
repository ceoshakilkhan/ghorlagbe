import { useEffect, useState } from "react";
import {
  Building2,
  CircleDollarSign,
  Home,
  LayoutDashboard,
  Link2,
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
  | "assignments";
type AdminData = {
  roles: RoleRecord[];
  buildings: Building[];
  apartments: ManagedApartment[];
  users: ManagedUser[];
  payments: Payment[];
  payouts: Payout[];
  assignments: ManagerAssignment[];
};
type Mutation = (path: string, body: object, label: string) => Promise<boolean>;
type Removal = (path: string, label: string) => Promise<void>;

const emptyData: AdminData = {
  roles: [],
  buildings: [],
  apartments: [],
  users: [],
  payments: [],
  payouts: [],
  assignments: [],
};
const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={16} /> },
  { id: "buildings", label: "Buildings", icon: <Building2 size={16} /> },
  { id: "apartments", label: "Apartments", icon: <Home size={16} /> },
  { id: "users", label: "Users", icon: <UserCog size={16} /> },
  { id: "payments", label: "Payments", icon: <Receipt size={16} /> },
  { id: "payouts", label: "Payouts", icon: <WalletCards size={16} /> },
  { id: "assignments", label: "Assignments", icon: <Link2 size={16} /> },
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

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const summaryResponse = await api<{ data: Summary }>(
        "/dashboard/summary",
      );
      setSummary(summaryResponse.data);
      if (user.role === "Admin") {
        const [roles, buildings, apartments, users, payments, payouts, assignments] =
          await Promise.all([
            api<{ data: RoleRecord[] }>("/roles"),
            api<{ data: Building[] }>("/buildings?limit=100"),
            api<{ data: ManagedApartment[] }>("/apartments?limit=100"),
            api<{ data: ManagedUser[] }>("/users?limit=100"),
            api<{ data: Payment[] }>("/payments?limit=100"),
            api<{ data: Payout[] }>("/payouts?limit=100"),
            api<{ data: ManagerAssignment[] }>("/manager-assignments"),
          ]);
        setData({
          roles: roles.data,
          buildings: buildings.data,
          apartments: apartments.data,
          users: users.data,
          payments: payments.data,
          payouts: payouts.data,
          assignments: assignments.data,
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

  const create: Mutation = async (path, body, label) => {
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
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
          <Stat
            label="Properties"
            value={summary?.buildings ?? 0}
            icon={<Building2 />}
          />
          <Stat
            label="Apartments"
            value={summary?.apartments ?? 0}
            icon={<Building2 />}
          />
          <Stat
            label="Tenants"
            value={summary?.tenants ?? 0}
            icon={<Users />}
          />
          <Stat
            label="Pending payments"
            value={summary?.pendingPayments ?? 0}
            icon={<CircleDollarSign />}
          />
        </div>
        {user.role === "Admin" ? (
          <AdminWorkspace
            tab={tab}
            setTab={setTab}
            data={data}
            create={create}
            remove={remove}
          />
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

function AdminWorkspace({
  tab,
  setTab,
  data,
  create,
  remove,
}: {
  tab: Tab;
  setTab: (tab: Tab) => void;
  data: AdminData;
  create: Mutation;
  remove: Removal;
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
      {tab === "overview" && <Overview data={data} />}
      {tab === "buildings" && (
        <Buildings data={data} create={create} remove={remove} />
      )}
      {tab === "apartments" && (
        <Apartments data={data} create={create} remove={remove} />
      )}
      {tab === "users" && (
        <UsersPanel data={data} create={create} remove={remove} />
      )}
      {tab === "payments" && (
        <Payments data={data} create={create} remove={remove} />
      )}
      {tab === "payouts" && (
        <Payouts data={data} create={create} remove={remove} />
      )}
      {tab === "assignments" && (
        <Assignments data={data} create={create} remove={remove} />
      )}
    </section>
  );
}

function Overview({ data }: { data: AdminData }) {
  const items = [
    ["Buildings", data.buildings.length],
    ["Apartments", data.apartments.length],
    ["Users", data.users.length],
    ["Payments", data.payments.length],
    ["Payouts", data.payouts.length],
    ["Assignments", data.assignments.length],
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
        {items.map(([label, value]) => (
          <div className="overview-item" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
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

function Buildings({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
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
        {data.buildings.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.address}</small></td><td>{item.city}</td><td>{item.apartments ?? 0}</td><td>{item.occupied ?? 0}</td><td><Delete onClick={() => void remove(`/buildings/${item.id}`, "building")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function Apartments({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
  const [form, setForm] = useState({ buildingId: "", unitNumber: "", floor: "1", type: "", rentAmount: "0", status: "available" });
  return (
    <Panel title="Apartments" description="Add units, set their rent, and remove units from any property.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/apartments", { ...form, floor: Number(form.floor), rentAmount: Number(form.rentAmount) }, "apartment")) setForm({ buildingId: "", unitNumber: "", floor: "1", type: "", rentAmount: "0", status: "available" }); }}>
        <Field label="Building"><select required value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}><option value="">Select building</option>{data.buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Unit number"><input required value={form.unitNumber} onChange={(e) => setForm({ ...form, unitNumber: e.target.value })} /></Field>
        <Field label="Floor"><input required min="1" type="number" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} /></Field>
        <Field label="Type"><input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></Field>
        <Field label="Monthly rent"><input min="0" type="number" value={form.rentAmount} onChange={(e) => setForm({ ...form, rentAmount: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="available">Available</option><option value="occupied">Occupied</option></select></Field>
      </FormGrid>
      <Table headers={["Unit", "Building", "Floor", "Rent", "Status", ""]} empty="No apartments created yet.">
        {data.apartments.map((item) => <tr key={item.id}><td><strong>{item.unitNumber}</strong><small>{item.type || "Apartment"}</small></td><td>{item.building}</td><td>{item.floor}</td><td>৳{Number(item.rentAmount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Delete onClick={() => void remove(`/apartments/${item.id}`, "apartment")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function UsersPanel({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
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
        {data.users.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td><Status value={item.role} /></td><td><Delete onClick={() => void remove(`/users/${item.id}`, "user")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function Payments({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
  const [form, setForm] = useState({ userId: "", apartmentId: "", paymentMonth: "", amount: "", paymentDate: "", status: "paid" });
  return (
    <Panel title="Payments" description="Record rent payments and remove incorrect entries.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/payments", { ...form, amount: Number(form.amount), paymentDate: form.paymentDate || undefined }, "payment")) setForm({ userId: "", apartmentId: "", paymentMonth: "", amount: "", paymentDate: "", status: "paid" }); }}>
        <Field label="Tenant"><select required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}><option value="">Select tenant</option>{data.users.filter((item) => item.role === "Tenant").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Apartment"><select required value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: e.target.value })}><option value="">Select apartment</option>{data.apartments.map((item) => <option key={item.id} value={item.id}>{item.building} · {item.unitNumber}</option>)}</select></Field>
        <Field label="Payment month"><input required type="date" value={form.paymentMonth} onChange={(e) => setForm({ ...form, paymentMonth: e.target.value })} /></Field>
        <Field label="Amount"><input required min="1" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Payment date"><input type="date" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="paid">Paid</option><option value="pending">Pending</option><option value="overdue">Overdue</option></select></Field>
      </FormGrid>
      <Table headers={["Tenant", "Apartment", "Month", "Amount", "Status", ""]} empty="No payments found.">
        {data.payments.map((item) => <tr key={item.id}><td>{item.tenant}</td><td>{item.apartment}</td><td>{formatDate(item.paymentMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Delete onClick={() => void remove(`/payments/${item.id}`, "payment")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function Payouts({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
  const [form, setForm] = useState({ userId: "", apartmentId: "", payoutMonth: "", amount: "", payoutDate: "", status: "pending" });
  return (
    <Panel title="Payouts" description="Track owner payouts and remove incorrect financial records.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/payouts", { ...form, amount: Number(form.amount), payoutDate: form.payoutDate || undefined }, "payout")) setForm({ userId: "", apartmentId: "", payoutMonth: "", amount: "", payoutDate: "", status: "pending" }); }}>
        <Field label="Owner"><select required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}><option value="">Select owner</option>{data.users.filter((item) => item.role === "Owner").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Apartment"><select required value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: e.target.value })}><option value="">Select apartment</option>{data.apartments.map((item) => <option key={item.id} value={item.id}>{item.building} · {item.unitNumber}</option>)}</select></Field>
        <Field label="Payout month"><input required type="date" value={form.payoutMonth} onChange={(e) => setForm({ ...form, payoutMonth: e.target.value })} /></Field>
        <Field label="Amount"><input required min="1" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Payout date"><input type="date" value={form.payoutDate} onChange={(e) => setForm({ ...form, payoutDate: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="pending">Pending</option><option value="paid">Paid</option></select></Field>
      </FormGrid>
      <Table headers={["Owner", "Apartment", "Month", "Amount", "Status", ""]} empty="No payouts found.">
        {data.payouts.map((item) => <tr key={item.id}><td>{item.owner}</td><td>{item.apartment}</td><td>{formatDate(item.payoutMonth)}</td><td>৳{Number(item.amount).toLocaleString()}</td><td><Status value={item.status} /></td><td><Delete onClick={() => void remove(`/payouts/${item.id}`, "payout")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function Assignments({ data, create, remove }: { data: AdminData; create: Mutation; remove: Removal }) {
  const [form, setForm] = useState({ managerId: "", buildingId: "", apartmentId: "" });
  return (
    <Panel title="Manager assignments" description="Give managers access to a complete building or one specific apartment.">
      <FormGrid onSubmit={async (event) => { event.preventDefault(); if (await create("/manager-assignments", { ...form, apartmentId: form.apartmentId || undefined }, "assignment")) setForm({ managerId: "", buildingId: "", apartmentId: "" }); }}>
        <Field label="Manager"><select required value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}><option value="">Select manager</option>{data.users.filter((item) => item.role === "Manager").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Building"><select required value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}><option value="">Select building</option>{data.buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Apartment (optional)"><select value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: e.target.value })}><option value="">Entire building</option>{data.apartments.filter((item) => item.buildingId === form.buildingId).map((item) => <option key={item.id} value={item.id}>{item.unitNumber}</option>)}</select></Field>
      </FormGrid>
      <Table headers={["Manager", "Building", "Apartment", ""]} empty="No assignments found.">
        {data.assignments.map((item) => <tr key={item.id}><td>{item.manager}</td><td>{item.building}</td><td>{item.apartment || "Entire building"}</td><td><Delete onClick={() => void remove(`/manager-assignments/${item.id}`, "assignment")} /></td></tr>)}
      </Table>
    </Panel>
  );
}

function Table({ headers, children }: { headers: string[]; empty: string; children: React.ReactNode }) {
  return <div className="table-wrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
function Delete({ onClick }: { onClick: () => void }) { return <button className="icon-danger" title="Delete" aria-label="Delete" onClick={onClick}><Trash2 size={15} /></button>; }
function Status({ value }: { value: string }) { return <span className={`status status-${value.toLowerCase()}`}>{value}</span>; }
function formatDate(value?: string) { return value ? new Date(value).toLocaleDateString() : "-"; }
function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) { return <div className="dashboard-stat"><div>{icon}</div><small>{label}</small><strong>{value}</strong></div>; }
