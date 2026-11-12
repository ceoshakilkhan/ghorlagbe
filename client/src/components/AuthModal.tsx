import { useState } from "react";
import { ArrowRight, LogIn, UserPlus, X } from "lucide-react";
import { api } from "../api";
import type { AuthResponse } from "../types";

type Props = {
  mode: "login" | "register";
  onClose: () => void;
  onSuccess: (response: AuthResponse) => void;
};

export function AuthModal({ mode, onClose, onSuccess }: Props) {
  const [register, setRegister] = useState(mode === "register");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "Tenant",
  });
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const response = await api<AuthResponse>(
        register ? "/auth/register" : "/auth/login",
        {
          method: "POST",
          body: JSON.stringify(form),
        },
      );
      onSuccess(response);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Authentication failed.",
      );
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="auth-modal">
        <button className="modal-close" onClick={onClose}>
          <X size={19} />
        </button>
        <div className="modal-icon">{register ? <UserPlus /> : <LogIn />}</div>
        <p className="eyebrow">
          {register ? "JOIN GHORLAGBE" : "WELCOME BACK"}
        </p>
        <h2>{register ? "Create your account" : "Log in to your account"}</h2>
        <p className="modal-subtitle">
          {register
            ? "Save homes and manage your rental journey."
            : "Access your personalized rental workspace."}
        </p>
        <form onSubmit={submit}>
          {register && (
            <label>
              Full name
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </label>
          )}
          {register && (
            <label>
              Account type
              <select
                value={form.role}
                onChange={(event) =>
                  setForm({ ...form, role: event.target.value })
                }
              >
                <option value="Tenant">Tenant</option>
                <option value="Owner">Apartment owner</option>
              </select>
            </label>
          )}
          <label>
            Email address
            <input
              required
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
          </label>
          <label>
            Password
            <input
              required
              minLength={8}
              type="password"
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="button-primary submit-button">
            {register ? "Create account" : "Log in"} <ArrowRight size={16} />
          </button>
        </form>
        <p className="switch-auth">
          {register ? "Already have an account?" : "New to GhorLagbe?"}{" "}
          <button onClick={() => setRegister(!register)}>
            {register ? "Log in" : "Create an account"}
          </button>
        </p>
      </div>
    </div>
  );
}
