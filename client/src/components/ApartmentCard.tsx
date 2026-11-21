import { ArrowRight, Building2 } from "lucide-react";
import type { Apartment } from "../types";
import { API_ORIGIN } from "../api";

const imageUrl = (url: string) => url.startsWith("/uploads/") ? `${API_ORIGIN}${url}` : url;

const money = (value: number) => `৳${Number(value).toLocaleString("en-BD")}`;

export function ApartmentCard({
  apartment,
  onView,
}: {
  apartment: Apartment;
  onView: (apartment: Apartment) => void;
}) {
  return (
    <article className="apartment-card">
      <button
        type="button"
        className="apartment-image"
        onClick={() => onView(apartment)}
        aria-label={`Open details for ${apartment.building}, unit ${apartment.unitNumber}`}
      >
        {apartment.images?.[0]?.url ? (
          <img src={imageUrl(apartment.images[0].url)} alt={`${apartment.building} ${apartment.unitNumber}`} />
        ) : (
          <Building2 size={42} />
        )}
        <span>Available</span>
        {apartment.tag && <b className="apartment-card-tag">{apartment.tag}</b>}
      </button>
      <div className="apartment-card-body">
        <div className="card-title">
          <div>
            <h3>{apartment.building}</h3>
            <p>
              {apartment.unitNumber} · {apartment.city}
            </p>
          </div>
          <strong>
            {money(apartment.rentAmount)}
            <small>/month</small>
          </strong>
        </div>
        <div className="card-meta">
          <span>{apartment.type ?? "Apartment"}</span>
          <span>
            {apartment.size
              ? `${apartment.size} sq ft`
              : `Floor ${apartment.floor}`}
          </span>
        </div>
        <button className="card-link" onClick={() => onView(apartment)}>
          View details <ArrowRight size={15} />
        </button>
      </div>
    </article>
  );
}
