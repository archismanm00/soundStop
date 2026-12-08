
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  SlidersHorizontal,
  X,
  ShoppingCart,
} from "lucide-react";
import api, { getApiError } from "../services/api";
import ProductCard from "../components/products/ProductCard";
import { useAuth } from "../context/AuthContext";

const conditions = [
  ["new", "New"],
  ["like_new", "Like new"],
  ["very_good", "Very good"],
  ["good", "Good"],
  ["acceptable", "Acceptable"],
];

const dollars = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(cents || 0) / 100);

export default function Browse() {
  const { id } = useParams();
  const location = useLocation();

  const {
    user,
    loading: authLoading,
    backendReady,
    syncError,
  } = useAuth();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [condition, setCondition] = useState("");
  const [category, setCategory] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [addingToCart, setAddingToCart] = useState(false);
  const [cartNotice, setCartNotice] = useState("");
  const [cartError, setCartError] = useState("");

  const pageSize = 20;

  const query = useMemo(() => {
    const params = new URLSearchParams();

    if (search.trim()) params.set("q", search.trim());
    if (condition) params.set("condition", condition);
    if (category) params.set("category_id", category);

    if (minPrice !== "") {
      params.set(
        "min_price_cents",
        String(Math.round(Number(minPrice) * 100))
      );
    }

    if (maxPrice !== "") {
      params.set(
        "max_price_cents",
        String(Math.round(Number(maxPrice) * 100))
      );
    }

    return params;
  }, [search, condition, category, minPrice, maxPrice]);

  async function loadProducts(reset = true) {
    setLoading(true);
    setError("");

    const nextOffset = reset ? 0 : offset;

    try {
      const params = new URLSearchParams(query);
      params.set("limit", String(pageSize));
      params.set("offset", String(nextOffset));

      const { data } = await api.get(
        `/products?${params.toString()}`
      );

      const rows = Array.isArray(data.products)
        ? data.products
        : [];

      setProducts((previous) =>
        reset ? rows : [...previous, ...rows]
      );

      setOffset(nextOffset + rows.length);
      setHasMore(rows.length === pageSize);
    } catch (err) {
      setError(
        getApiError(
          err,
          "Could not load listings. Check that the backend is running."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api.get("/categories")
      .then(({ data }) => {
        setCategories(data.categories || []);
      })
      .catch(() => {
        setCategories([]);
      });
  }, []);

  useEffect(() => {
    loadProducts(true);

    // Query changes should reset pagination and reload results.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (!id) {
      setSelected(null);
      setDetailError("");
      setCartNotice("");
      setCartError("");
      return;
    }

    let active = true;

    setSelected(null);
    setDetailLoading(true);
    setDetailError("");
    setCartNotice("");
    setCartError("");

    api.get(`/products/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (active) {
          setSelected(data.product);
        }
      })
      .catch((err) => {
        if (active) {
          setDetailError(
            getApiError(err, "Could not load this listing.")
          );
        }
      })
      .finally(() => {
        if (active) {
          setDetailLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  function clearFilters() {
    setSearch("");
    setCondition("");
    setCategory("");
    setMinPrice("");
    setMaxPrice("");
  }

  async function addToCart() {
    if (!selected) return;

    setCartError("");
    setCartNotice("");

    // Direct unauthenticated access to this action goes to login.
    if (!user) {
      return;
    }

    // Wait until Firebase authentication and backend profile
    // synchronization are both complete.
    if (!backendReady) {
      setCartError(
        syncError ||
        "Your account is still being prepared. Please try again shortly."
      );
      return;
    }

    if (Number(selected.inventory_quantity) <= 0) {
      setCartError("This product is currently out of stock.");
      return;
    }

    setAddingToCart(true);

    try {
      await api.post("/cart/items", {
        product_id: selected.id,
        quantity: 1,
      });

      setCartNotice(
        `${selected.title} has been added to your cart.`
      );
    } catch (err) {
      setCartError(
        getApiError(err, "Could not add this product to your cart.")
      );
    } finally {
      setAddingToCart(false);
    }
  }

  return (
    <main className="shell page-main">
      <div className="page-intro">
        <p className="eyebrow">
          <span /> THE COLLECTION
        </p>

        <h1>
          Find your next<br />
          <em>favorite record.</em>
        </h1>

        <p className="intro-copy">
          Explore vinyl, CDs, and cassettes from independent sellers.
        </p>
      </div>

      <section className="filter-panel" aria-label="Product filters">
        <div className="filter-field search-field">
          <label htmlFor="search">Search the collection</label>
          <input
            id="search"
            type="search"
            maxLength="200"
            placeholder="Try Rumours, Blue Note..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="filter-field">
          <label htmlFor="condition">Condition</label>
          <select
            id="condition"
            value={condition}
            onChange={(event) => setCondition(event.target.value)}
          >
            <option value="">All conditions</option>
            {conditions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-field">
          <label htmlFor="category">Category</label>
          <select
            id="category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-field">
          <label htmlFor="min-price">Min. price ($)</label>
          <input
            id="min-price"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={minPrice}
            onChange={(event) => setMinPrice(event.target.value)}
          />
        </div>

        <div className="filter-field">
          <label htmlFor="max-price">Max. price ($)</label>
          <input
            id="max-price"
            type="number"
            min="0"
            step="0.01"
            placeholder="Any"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
          />
        </div>

        <div className="filter-footer">
          <span>
            <SlidersHorizontal size={15} /> REFINE YOUR SEARCH
          </span>

          <button className="clear-button" onClick={clearFilters}>
            Clear filters <X size={14} />
          </button>
        </div>
      </section>

      {minPrice !== "" &&
        maxPrice !== "" &&
        Number(minPrice) > Number(maxPrice) && (
          <p className="form-error">
            Maximum price must be at least the minimum price.
          </p>
        )}

      <div className="results-heading">
        <div>
          <p className="eyebrow">THE MARKETPLACE</p>
          <h2>Available records</h2>
        </div>

        <span>
          {products.length}
          {hasMore ? "+" : ""} LISTINGS
        </span>
      </div>

      {error && (
        <div className="notice notice-error">
          {error}{" "}
          <button onClick={() => loadProducts(true)}>
            Retry
          </button>
        </div>
      )}

      {loading && products.length === 0 && (
        <div className="loading-state">
          Finding good records...
        </div>
      )}

      {!loading && !error && products.length === 0 && (
        <div className="empty-state">
          <div className="empty-record">◎</div>
          <h3>Nothing in this groove.</h3>
          <p>
            Try changing your search or clearing a filter.
          </p>
          <button
            className="button button-dark"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      )}

      <div className="product-grid">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>

      {hasMore && (
        <div className="load-more-wrap">
          <button
            className="button button-outline"
            disabled={loading}
            onClick={() => loadProducts(false)}
          >
            {loading ? "Loading..." : "Load more listings"}
            <ArrowUpRight size={16} />
          </button>
        </div>
      )}

      {id && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              window.history.pushState({}, "", "/browse");
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
          }}
        >
          <section
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Product details"
          >
            <Link className="modal-close" to="/browse">
              <X />
            </Link>

            {detailLoading && (
              <p className="loading-state">
                Loading listing...
              </p>
            )}

            {detailError && (
              <div className="notice notice-error">
                {detailError}
              </div>
            )}

            {selected && (
              <div className="detail-layout">
                <div className="detail-art">
                  {selected.primary_image_url ? (
                    <img
                      src={selected.primary_image_url}
                      alt={selected.title}
                    />
                  ) : (
                    <div className="record-art">
                      <div className="record-disc">
                        <span />
                      </div>
                    </div>
                  )}
                </div>

                <div className="detail-copy">
                  <p className="eyebrow">
                    SOUNDSTOP MARKETPLACE
                  </p>

                  <h2>{selected.title}</h2>

                  <p className="detail-price">
                    {dollars(selected.price_cents)}
                  </p>

                  <p className="detail-condition">
                    {(selected.condition || "").replaceAll("_", " ")}
                  </p>

                  <p>
                    {selected.description ||
                      "No description provided."}
                  </p>

                  <div className="detail-facts">
                    <span>Seller</span>
                    <strong>
                      {selected.store_name || "Independent seller"}
                    </strong>

                    <span>Available</span>
                    <strong>
                      {selected.inventory_quantity ?? "—"}
                    </strong>

                    {selected.brand && (
                      <>
                        <span>Label / Brand</span>
                        <strong>{selected.brand}</strong>
                      </>
                    )}

                    {selected.release_year && (
                      <>
                        <span>Release year</span>
                        <strong>{selected.release_year}</strong>
                      </>
                    )}
                  </div>

                  {/* CART FEEDBACK */}
                  {cartError && (
                    <div className="notice notice-error">
                      {cartError}
                    </div>
                  )}

                  {cartNotice && (
                    <div className="notice notice-success">
                      {cartNotice}
                    </div>
                  )}

                  {/* AUTHENTICATED USER */}
                  {user && (
                    <>
                      {!backendReady ? (
                        <div>
                          <button className="button button-dark" disabled>
                            Preparing your account...
                          </button>

                          {syncError && (
                            <div className="notice notice-error">
                              {syncError}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="detail-actions">
                          <button
                            className="button button-dark"
                            onClick={addToCart}
                            disabled={
                              addingToCart ||
                              Number(selected.inventory_quantity) <= 0
                            }
                          >
                            <ShoppingCart size={17} />
                            {Number(selected.inventory_quantity) <= 0
                              ? "Out of stock"
                              : addingToCart
                                ? "Adding to cart..."
                                : "Add to cart"}
                          </button>

                          {cartNotice && (
                            <Link
                              className="button button-outline"
                              to="/cart"
                            >
                              View your cart <ArrowUpRight size={16} />
                            </Link>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* AUTHENTICATION STILL BEING CHECKED */}
                  {!user && authLoading && (
                    <button
                      className="button button-dark"
                      disabled
                    >
                      Checking your account...
                    </button>
                  )}

                  {/* SIGNED-OUT USER */}
                  {!user && !authLoading && (
                    <Link
                      className="button button-dark"
                      to="/login"
                      state={{ from: location.pathname }}
                    >
                      Sign in to purchase
                      <ArrowUpRight size={16} />
                    </Link>
                  )}

                  <Link className="back-link" to="/browse">
                    <ArrowLeft size={15} /> Back to browsing
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
