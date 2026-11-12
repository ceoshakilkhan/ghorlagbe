import { ArrowRight, Building2 } from "lucide-react";
import type { Apartment } from "../types";

const money = (value: number) => `৳${Number(value).toLocaleString("en-BD")}`;

export function ApartmentCard({
  apartment,
  onView,
}: {
  apartment: Apartment;
  onView: () => void;
}) {
  return (
    <article className="apartment-card">
      <div className="apartment-image">
        <Building2 size={42} />
        <span>Available</span>
      </div>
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
        <button className="card-link" onClick={onView}>
          View details <ArrowRight size={15} />
        </button>
      </div>
    </article>
  );
}
