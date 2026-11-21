import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  CircleDollarSign,
  LogIn,
  Menu,
  MessageCircle,
  Search,
  X,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api, API_ORIGIN } from "../api";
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
  const [selectedApartment, setSelectedApartment] = useState<Apartment | null>(null);
  const [tagFilter, setTagFilter] = useState<"All" | "Bachelor" | "Family">("All");
  const [error, setError] = useState("");

  const loadApartments = async (
    term = "",
    tag: "All" | "Bachelor" | "Family" = tagFilter,
  ) => {
    try {
      const response = await api<{ data: Apartment[] }>(
        `/apartments/public?${new URLSearchParams({ ...(term ? { search: term } : {}), ...(tag !== "All" ? { tag } : {}) }).toString()}`,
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

  useEffect(() => {
    const openHashListing = () => {
      const match = window.location.hash.match(/^#apartment=(.+)$/);
      if (!match) {
        setSelectedApartment(null);
        return;
      }
      void api<{ data: Apartment }>(`/apartments/public/${encodeURIComponent(match[1])}`)
        .then((response) => setSelectedApartment(response.data))
        .catch(() => setSelectedApartment(null));
    };
    openHashListing();
    window.addEventListener("hashchange", openHashListing);
    return () => window.removeEventListener("hashchange", openHashListing);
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
            <button onClick={() => void loadApartments(search, tagFilter)}>Search</button>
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
          <div className="tag-filters" aria-label="Filter apartments by tenant type">
            {(["All", "Bachelor", "Family"] as const).map((tag) => (
              <button
                key={tag}
                className={tagFilter === tag ? "active" : ""}
                onClick={() => {
                  setTagFilter(tag);
                  void loadApartments(search, tag);
                }}
              >
                {tag}
              </button>
            ))}
          </div>
          <div className="apartment-grid">
            {apartments.map((apartment) => (
              <ApartmentCard
                key={apartment.id}
                apartment={apartment}
                onView={(listing) => {
                  setSelectedApartment(listing);
                  window.history.replaceState(null, "", `#apartment=${listing.id}`);
                }}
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
      {selectedApartment && (
        <ApartmentDetailModal
          apartment={selectedApartment}
          onClose={() => {
            setSelectedApartment(null);
            window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
          }}
        />
      )}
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

function ApartmentDetailModal({
  apartment,
  onClose,
}: {
  apartment: Apartment;
  onClose: () => void;
}) {
  const listingUrl = `${window.location.origin}${window.location.pathname}#apartment=${apartment.id}`;
  const message = `Apartment ID: ${apartment.id}\nI'm interested in ${apartment.building}, Unit ${apartment.unitNumber}.\nTag: ${apartment.tag || "Family"}\n৳${Number(apartment.rentAmount).toLocaleString("en-BD")}/month\n${apartment.address}, ${apartment.city}\n${listingUrl}`;
  const whatsappUrl = `https://wa.me/8801910369221?text=${encodeURIComponent(message)}`;

  return (
    <div
      className="modal-backdrop apartment-detail-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <article className="apartment-detail-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close apartment details">
          <X size={20} />
        </button>
        <div className="apartment-gallery">
          {apartment.images?.length ? apartment.images.map((image, index) => (
            <figure className={index === 0 ? "gallery-main" : ""} key={`${image.url}-${index}`}>
              <img src={image.url.startsWith("/uploads/") ? `${API_ORIGIN}${image.url}` : image.url} alt={image.caption || `${apartment.building} ${apartment.unitNumber}`} />
              {image.caption && <figcaption>{image.caption}</figcaption>}
            </figure>
          )) : <div className="gallery-placeholder"><Building2 size={52} /></div>}
        </div>
        <div className="apartment-detail-copy">
          <p className="eyebrow">AVAILABLE APARTMENT</p>
          <div className="detail-title-row">
            <div>
              <h2>{apartment.building}</h2>
              <p>{apartment.address}, {apartment.city}</p>
            </div>
            <strong>৳{Number(apartment.rentAmount).toLocaleString("en-BD")}<small>/month</small></strong>
          </div>
          <div className="detail-tag-row"><span className="apartment-tag">{apartment.tag || "Family"}</span></div>
          <div className="detail-spec-grid">
            <div><small>Unit</small><strong>{apartment.unitNumber}</strong></div>
            <div><small>Floor</small><strong>{apartment.floor}</strong></div>
            <div><small>Type</small><strong>{apartment.type || "Apartment"}</strong></div>
            <div><small>Size</small><strong>{apartment.size ? `${apartment.size} sq ft` : "Not listed"}</strong></div>
          </div>
          <div className="detail-description">
            <h3>About this apartment</h3>
            <p>{apartment.description || "A comfortable apartment available for rent. Contact us for a viewing and complete details."}</p>
          </div>
          <a className="whatsapp-button" href={whatsappUrl} target="_blank" rel="noreferrer">
            <MessageCircle size={18} /> Ask on WhatsApp
          </a>
        </div>
      </article>
    </div>
  );
}
