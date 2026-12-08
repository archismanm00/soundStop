import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

const money = (cents) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
    .format(Number(cents || 0) / 100);

const conditionName = (value = "") =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function ProductCard({ product }) {
  const image = product.primary_image_url || product.image_url;
  return (
    <article className="product-card">
      <Link className="product-artwork" to={`/product/${product.id}`}>
        {image ? (
          <img src={image} alt={product.title} loading="lazy"
            onError={(event) => { event.currentTarget.style.display = "none"; }} />
        ) : (
          <div className="record-art" aria-hidden="true">
            <div className="record-disc"><span /></div>
            <span className="artwork-caption">SOUNDSTOP</span>
          </div>
        )}
        <span className="artwork-arrow"><ArrowUpRight size={18} /></span>
      </Link>
      <div className="product-info">
        <div className="product-meta">
          <span>{conditionName(product.condition)}</span>
          {product.release_year && <span>{product.release_year}</span>}
        </div>
        <Link to={`/product/${product.id}`} className="product-title">{product.title}</Link>
        <div className="product-bottom">
          <span className="product-price">{money(product.price_cents)}</span>
          <span className="product-seller">{product.store_name || "Independent seller"}</span>
        </div>
      </div>
    </article>
  );
}
