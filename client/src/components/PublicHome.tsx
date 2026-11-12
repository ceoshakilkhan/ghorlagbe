import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  CircleDollarSign,
  LogIn,
  Menu,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api } from "../api";
import { ApartmentCard } from "./ApartmentCard";
import { AuthModal } from "./AuthModal";
import type { Apartment, AuthResponse } from "../types";

export function PublicHome({
  isAuthenticated,
  onAuth,
  onDashboard,
  onLogout,
}: {
  isAuthenticated: boolean;
  onAuth: (response: AuthResponse) => void;
  onDashboard: () => void;
  onLogout: () => void;
}) {
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [search, setSearch] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | null>(null);
  const [error, setError] = useState("");

  const loadApartments = async (term = "") => {
    try {
      const response = await api<{ data: Apartment[] }>(
        `/apartments/public${term ? `?search=${encodeURIComponent(term)}` : ""}`,
      );
      setApartments(response.data);
      setError("");
    } catch {
      setError(
        "Unable to load apartments. Please check the server connection.",
      );
    }
  };
  useEffect(() => {
    void loadApartments();
  }, []);

  return (
    <div className="website">
      <header className="site-header">
        <a className="site-brand" href="/">
          <span className="brand-mark">G</span>Ghor<span>Lagbe</span>
        </a>
        <nav className="site-nav">
          <a href="#apartments">Find a home</a>
          <a href="#how-it-works">How it works</a>
          <a href="#about">About us</a>
        </nav>
        <div className="site-actions">
          {isAuthenticated ? (
            <>
              <button className="button-outline" onClick={onDashboard}>
                Dashboard
              </button>
              <button className="button-ghost" onClick={onLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button
                className="button-ghost"
                onClick={() => setAuthMode("login")}
              >
                <LogIn size={16} /> Log in
              </button>
              <button
                className="button-primary"
                onClick={() => setAuthMode("register")}
              >
                Get started <ArrowRight size={16} />
              </button>
            </>
          )}
        </div>
        <button className="site-menu">
          <Menu />
        </button>
      </header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">YOUR NEXT HOME IS HERE</p>
            <h1>
              Find a place
              <br />
              you’ll <em>love</em> to live.
            </h1>
            <p className="hero-text">
              Discover comfortable apartments in the best neighborhoods. Simple
              renting, transparent pricing, and a place that feels like home.
            </p>
            <div className="hero-actions">
              <a className="button-primary large" href="#apartments">
                Explore apartments <ArrowRight size={17} />
              </a>
              <button
                className="button-ghost large"
                onClick={() => setAuthMode("register")}
              >
                List your property
              </button>
            </div>
            <div className="hero-trust">
              <div className="trust-avatars">
                <span>R</span>
                <span>N</span>
                <span>A</span>
                <span>+</span>
              </div>
              <span>
                Trusted by <strong>2,000+</strong> happy residents
              </span>
            </div>
          </div>
          <div className="hero-art">
            <div className="art-building">
              <div className="building-top">GHORLAGBE RESIDENCES</div>
              <div className="building-windows">
                {Array.from({ length: 18 }, (_, index) => (
                  <i key={index} />
                ))}
              </div>
              <div className="building-door" />
            </div>
            <div className="art-card">
              <Building2 size={17} />
              <div>
                <strong>Beautiful spaces</strong>
                <small>Designed for your life</small>
              </div>
            </div>
          </div>
        </section>
        <section className="search-section">
          <div>
            <p className="eyebrow">START EXPLORING</p>
            <h2>Where do you want to live?</h2>
          </div>
          <div className="search-box">
            <Search size={19} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) =>
                event.key === "Enter" && void loadApartments(search)
              }
              placeholder="Search by city, building or unit"
            />
            <button onClick={() => void loadApartments(search)}>Search</button>
          </div>
        </section>
        {error && <div className="public-error">{error}</div>}
        <section className="apartments-section" id="apartments">
          <div className="section-title">
            <div>
              <p className="eyebrow">AVAILABLE NOW</p>
              <h2>Homes you might love</h2>
              <p>Handpicked apartments ready for their next resident.</p>
            </div>
            <span className="result-count">{apartments.length} available</span>
          </div>
          <div className="apartment-grid">
            {apartments.map((apartment) => (
              <ApartmentCard
                key={apartment.id}
                apartment={apartment}
                onView={() => setAuthMode("register")}
              />
            ))}
            {!apartments.length && (
              <div className="empty-public">
                No available apartments found yet. Try another search.
              </div>
            )}
          </div>
        </section>
        <section className="feature-strip" id="how-it-works">
          <div>
            <ShieldCheck />
            <strong>Verified listings</strong>
            <span>Every home is reviewed</span>
          </div>
          <div>
            <CircleDollarSign />
            <strong>Transparent pricing</strong>
            <span>No hidden surprises</span>
          </div>
          <div>
            <Users />
            <strong>Human support</strong>
            <span>We’re here to help</span>
          </div>
        </section>
      </main>
      {authMode && (
        <AuthModal
          mode={authMode}
          onClose={() => setAuthMode(null)}
          onSuccess={(response) => {
            onAuth(response);
            setAuthMode(null);
          }}
        />
      )}
    </div>
  );
}
