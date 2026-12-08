
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  ArrowUpRight,
  Package,
  ShoppingBag,
  Store,
  TrendingUp,
  RefreshCw,
  X,
  Truck,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { getApiError } from "../services/api";

const tabs = [
  { id: "overview", label: "Overview", icon: TrendingUp },
  { id: "listings", label: "My listings", icon: Package },
  { id: "orders", label: "Orders & fulfillment", icon: ShoppingBag },
  { id: "store", label: "Store profile", icon: Store },
];

const money = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format((Number(cents) || 0) / 100);

const formatStatus = (status) =>
  String(status || "unfulfilled")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function SellerDashboard() {
  const { user, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState("overview");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savingId, setSavingId] = useState("");
  const [shippingId, setShippingId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editForm, setEditForm] = useState({
    title: "",
    price: "",
    inventory_quantity: "",
  });
  const [pendingDeactivation, setPendingDeactivation] = useState(null);

  // Load seller dashboard data.
  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [productResult, orderResult] = await Promise.allSettled([
        api.get("/products/mine"),
        api.get("/orders/seller"),
      ]);

      if (productResult.status !== "fulfilled") {
        throw productResult.reason;
      }

      setProducts(productResult.value.data.products || []);

      setOrders(
        orderResult.status === "fulfilled"
          ? orderResult.value.data.orders || []
          : []
      );

      if (orderResult.status === "rejected") {
        setNotice("Listings loaded. Seller orders could not be loaded yet.");
      }
    } catch (err) {
      setError(getApiError(err, "Could not load your seller dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadDashboard();
  }, [user, loadDashboard]);

  // Automatically dismiss notifications after 5 seconds.
  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(""), 5000);

    return () => clearTimeout(timer);
  }, [notice]);

  // Close deactivation modal with Escape.
  useEffect(() => {
    if (!pendingDeactivation) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setPendingDeactivation(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingDeactivation]);

  // Dashboard statistics.
  const activeListings = useMemo(
    () => products.filter((p) => p.status === "active").length,
    [products]
  );

  const inactiveListings = useMemo(
    () => products.filter((p) => p.status === "inactive").length,
    [products]
  );

  const sellerItems = useMemo(
    () => orders.flatMap((order) => order.items || []),
    [orders]
  );

  const deliveredCount = sellerItems.filter(
    (item) => item.fulfillment_status === "delivered"
  ).length;

  const shippedCount = sellerItems.filter(
    (item) => item.fulfillment_status === "shipped"
  ).length;

  // Mark an individual seller order item as shipped.
  async function handleMarkAsShipped(itemId) {
    if (!itemId || shippingId) return;

    setShippingId(itemId);
    setError("");
    setNotice("");

    try {
      const response = await api.patch(
        `/orders/seller/items/${itemId}/ship`
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Could not mark this item as shipped."
        );
      }

      const trackingNumber = response.data.item?.tracking_number;

      await loadDashboard();

      setNotice(
        trackingNumber
          ? `Item marked as shipped. Tracking ID: ${trackingNumber}`
          : "Item marked as shipped successfully."
      );
    } catch (err) {
      setError(
        getApiError(err, "Could not mark this item as shipped.")
      );
    } finally {
      setShippingId("");
    }
  }

  // Start editing a listing.
  function beginEdit(p) {
    setEditingId(p.id);

    setEditForm({
      title: p.title || "",
      price: (Number(p.price_cents) / 100).toFixed(2),
      inventory_quantity: String(p.inventory_quantity ?? 0),
    });

    setNotice("");
  }

  // Save listing changes.
  async function saveEdit(id) {
    const price_cents = Math.round(Number(editForm.price) * 100);
    const inventory_quantity = Number(editForm.inventory_quantity);

    if (
      !editForm.title.trim() ||
      !Number.isFinite(price_cents) ||
      price_cents < 0 ||
      !Number.isInteger(inventory_quantity) ||
      inventory_quantity < 0
    ) {
      setError(
        "Enter a valid title, price, and whole-number inventory quantity."
      );
      return;
    }

    setSavingId(id);
    setError("");

    try {
      await api.patch(`/products/${id}`, {
        title: editForm.title.trim(),
        price_cents,
        inventory_quantity,
      });

      setEditingId("");
      await loadDashboard();
      setNotice("Listing updated.");
    } catch (err) {
      setError(getApiError(err, "Could not update this listing."));
    } finally {
      setSavingId("");
    }
  }

  // Open the custom deactivation modal.
  function deactivate(p) {
    setPendingDeactivation(p);
    setError("");
    setNotice("");
  }

  // Confirm deactivation through the existing API.
  async function confirmDeactivation() {
    if (!pendingDeactivation || savingId) return;

    const product = pendingDeactivation;

    setSavingId(product.id);
    setPendingDeactivation(null);
    setError("");

    try {
      await api.delete(`/products/${product.id}`);

      await loadDashboard();

      setNotice("Listing deactivated successfully.");
    } catch (err) {
      setError(getApiError(err, "Could not deactivate this listing."));
    } finally {
      setSavingId("");
    }
  }

  if (authLoading) {
    return (
      <main className="shell page-main">
        <p className="loading-state">Loading...</p>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const panel = {
    background: "var(--surface, #fff)",
    border: "1px solid var(--border, #e7e2dc)",
    borderRadius: 12,
    padding: 20,
  };

  const muted = {
    color: "var(--muted, #777)",
    fontSize: 14,
  };

  return (
    <main className="shell page-main">
      {/* Dashboard heading */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 28,
        }}
      >
        <div>
          <p className="eyebrow">SELLER CENTER</p>
          <h1 style={{ marginBottom: 8 }}>Your store.</h1>
          <p style={muted}>
            Manage your listings and marketplace activity.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button
            className="button button-outline"
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>

          <Link className="button button-dark" to="/sell">
            Create a listing <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>

      {/* Dashboard navigation */}
      <nav
        aria-label="Seller dashboard sections"
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          borderBottom: "1px solid var(--border, #e7e2dc)",
          marginBottom: 24,
        }}
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? "page" : undefined}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "12px 14px",
              border: 0,
              borderBottom:
                activeTab === id
                  ? "2px solid #9a7652"
                  : "2px solid transparent",
              background: "transparent",
              color: "inherit",
              fontWeight: activeTab === id ? 700 : 500,
              cursor: "pointer",
            }}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>

      {/* Error notification */}
      {error && (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      )}

      {/* Dismissible success/information notification */}
      {notice && (
        <div
          className="notice"
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <span>{notice}</span>

          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
            style={{
              border: 0,
              background: "transparent",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              padding: 4,
              color: "inherit",
            }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {loading ? (
        <p className="loading-state">Loading seller information...</p>
      ) : (
        <>
          {/* Overview tab */}
          {activeTab === "overview" && (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 14,
                  marginBottom: 28,
                }}
              >
                {[
                  ["Active listings", activeListings, Package],
                  ["Inactive listings", inactiveListings, Store],
                  ["Seller orders", orders.length, ShoppingBag],
                  ["Items shipped", shippedCount, Truck],
                  ["Items delivered", deliveredCount, CheckCircle],
                ].map(([label, value, Icon]) => (
                  <section key={label} style={panel}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        ...muted,
                      }}
                    >
                      {label}
                      <Icon size={18} />
                    </div>

                    <div
                      style={{
                        fontSize: 30,
                        fontWeight: 700,
                        marginTop: 12,
                      }}
                    >
                      {value}
                    </div>
                  </section>
                ))}
              </div>

              <section style={panel}>
                <h2 style={{ marginTop: 0 }}>Recent listings</h2>

                {products.length === 0 ? (
                  <p style={muted}>
                    You haven't created any listings yet.
                  </p>
                ) : (
                  products.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 16,
                        padding: "12px 0",
                        borderTop: "1px solid var(--border, #eee)",
                      }}
                    >
                      <div>
                        <strong>{p.title}</strong>
                        <div style={muted}>
                          {p.status} · Qty {p.inventory_quantity}
                        </div>
                      </div>

                      <strong>{money(p.price_cents)}</strong>
                    </div>
                  ))
                )}
              </section>
            </>
          )}

          {/* Listings tab */}
          {activeTab === "listings" && (
            <section>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <h2>Your listings ({products.length})</h2>

                <Link className="button button-dark" to="/sell">
                  Add listing <ArrowUpRight size={16} />
                </Link>
              </div>

              {products.length === 0 ? (
                <div style={panel}>
                  You don't have any listings yet.{" "}
                  <Link to="/sell">Create your first listing</Link>.
                </div>
              ) : (
                <div style={{ display: "grid", gap: 12 }}>
                  {products.map((p) => (
                    <article
                      key={p.id}
                      style={{
                        ...panel,
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) auto",
                        gap: 16,
                        alignItems: "center",
                      }}
                    >
                      <div>
                        {editingId === p.id ? (
                          <div
                            style={{
                              display: "grid",
                              gap: 10,
                              maxWidth: 520,
                            }}
                          >
                            <label>
                              Title
                              <input
                                value={editForm.title}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    title: e.target.value,
                                  })
                                }
                              />
                            </label>

                            <label>
                              Price (USD)
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={editForm.price}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    price: e.target.value,
                                  })
                                }
                              />
                            </label>

                            <label>
                              Inventory
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={editForm.inventory_quantity}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    inventory_quantity: e.target.value,
                                  })
                                }
                              />
                            </label>
                          </div>
                        ) : (
                          <>
                            <strong>{p.title}</strong>
                            <div style={muted}>
                              {p.status} · Qty: {p.inventory_quantity} ·{" "}
                              {money(p.price_cents)}
                            </div>
                          </>
                        )}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          justifyContent: "flex-end",
                        }}
                      >
                        {editingId === p.id ? (
                          <>
                            <button
                              className="button button-dark"
                              disabled={savingId === p.id}
                              onClick={() => saveEdit(p.id)}
                            >
                              {savingId === p.id ? "Saving..." : "Save"}
                            </button>

                            <button
                              className="button button-outline"
                              onClick={() => setEditingId("")}
                              disabled={savingId === p.id}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              className="button button-outline"
                              disabled={
                                p.status === "sold" || savingId === p.id
                              }
                              onClick={() => beginEdit(p)}
                            >
                              Edit
                            </button>

                            {p.status !== "inactive" &&
                              p.status !== "sold" && (
                                <button
                                  className="button button-outline"
                                  disabled={savingId === p.id}
                                  onClick={() => deactivate(p)}
                                >
                                  Deactivate
                                </button>
                              )}
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Orders and fulfillment tab */}
          {activeTab === "orders" && (
            <section style={panel}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <h2 style={{ marginTop: 0, marginBottom: 6 }}>
                    Orders & fulfillment
                  </h2>
                  <p style={muted}>
                    Prepare orders and update shipment status for your items.
                  </p>
                </div>

                <button
                  className="button button-outline"
                  onClick={loadDashboard}
                  disabled={loading || Boolean(shippingId)}
                >
                  <RefreshCw size={16} /> Refresh orders
                </button>
              </div>

              {orders.length === 0 ? (
                <p style={muted}>No seller orders are available yet.</p>
              ) : (
                <div style={{ display: "grid", gap: 16 }}>
                  {orders.map((order, index) => (
                    <article
                      key={order.id || order.order_id || index}
                      style={{
                        border: "1px solid var(--border, #e7e2dc)",
                        borderRadius: 10,
                        padding: 16,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <strong>
                            Order #
                            {String(
                              order.order_number ||
                                order.id ||
                                order.order_id ||
                                ""
                            ).slice(0, 8)}
                          </strong>

                          <p style={{ ...muted, margin: "5px 0" }}>
                            {order.created_at
                              ? new Date(order.created_at).toLocaleString()
                              : "Date unavailable"}
                          </p>
                        </div>

                        <span
                          style={{
                            ...muted,
                            textTransform: "capitalize",
                          }}
                        >
                          Order status: {formatStatus(order.status)}
                        </span>
                      </div>

                      <div
                        style={{
                          marginTop: 12,
                          padding: "10px 12px",
                          background: "var(--background, #fafafa)",
                          borderRadius: 8,
                          fontSize: 13,
                        }}
                      >
                        Payment:{" "}
                        <strong>
                          {formatStatus(order.payment_status)}
                        </strong>
                      </div>

                      {Array.isArray(order.items) && order.items.length > 0 ? (
                        <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
                          {order.items.map((item) => {
                            const isShipped =
                              item.fulfillment_status === "shipped";
                            const isDelivered =
                              item.fulfillment_status === "delivered";
                            const isPaid =
                              order.payment_status === "succeeded";

                            return (
                              <div
                                key={item.id}
                                style={{
                                  borderTop: "1px solid var(--border, #eee)",
                                  paddingTop: 14,
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 16,
                                  flexWrap: "wrap",
                                }}
                              >
                                <div style={{ flex: "1 1 220px" }}>
                                  <strong>
                                    {item.product_name || "Product"}
                                  </strong>

                                  <p style={{ ...muted, margin: "5px 0" }}>
                                    Qty: {item.quantity} ·{" "}
                                    {money(item.line_total_cents)}
                                  </p>

                                  <p style={{ ...muted, margin: "5px 0" }}>
                                    Fulfillment:{" "}
                                    <strong>
                                      {formatStatus(item.fulfillment_status)}
                                    </strong>
                                  </p>

                                  {item.tracking_number && (
                                    <p
                                      style={{
                                        margin: "7px 0 0",
                                        fontSize: 13,
                                      }}
                                    >
                                      <Truck
                                        size={14}
                                        style={{
                                          verticalAlign: "middle",
                                          marginRight: 5,
                                        }}
                                      />
                                      Tracking ID:{" "}
                                      <strong>{item.tracking_number}</strong>
                                    </p>
                                  )}

                                  {item.shipped_at && (
                                    <p style={{ ...muted, margin: "5px 0" }}>
                                      Shipped:{" "}
                                      {new Date(
                                        item.shipped_at
                                      ).toLocaleString()}
                                    </p>
                                  )}

                                  {item.delivered_at && (
                                    <p style={{ ...muted, margin: "5px 0" }}>
                                      Delivered:{" "}
                                      {new Date(
                                        item.delivered_at
                                      ).toLocaleString()}
                                    </p>
                                  )}
                                </div>

                                <div>
                                  {isShipped || isDelivered ? (
                                    <span
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                        color: "var(--success, #27834a)",
                                        fontWeight: 600,
                                        fontSize: 14,
                                      }}
                                    >
                                      <CheckCircle size={16} />
                                      {isDelivered ? "Delivered" : "Shipped"}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="button button-dark"
                                      disabled={
                                        !isPaid ||
                                        shippingId === item.id ||
                                        Boolean(shippingId)
                                      }
                                      onClick={() =>
                                        handleMarkAsShipped(item.id)
                                      }
                                      title={
                                        !isPaid
                                          ? "Shipment is available after payment succeeds."
                                          : "Generate a tracking ID and mark this item as shipped."
                                      }
                                    >
                                      <Truck size={16} />
                                      {shippingId === item.id
                                        ? "Updating..."
                                        : "Mark as Shipped"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p style={muted}>
                          No item details were returned for this order.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <p style={{ ...muted, marginTop: 18 }}>
                Tracking IDs are generated automatically when you mark an
                eligible paid item as shipped. Customers can view the same
                tracking ID in their order details.
              </p>
            </section>
          )}

          {/* Store profile tab */}
          {activeTab === "store" && (
            <section style={panel}>
              <h2 style={{ marginTop: 0 }}>Store profile</h2>

              <p style={muted}>
                Your seller profile is created when you publish your first
                listing.
              </p>

              <p>
                Profile editing is not yet exposed by the seller API, so this
                section is read-only for this release. Your existing store
                profile remains unchanged.
              </p>

              <Link className="button button-outline" to="/sell">
                Create another listing <ArrowUpRight size={16} />
              </Link>
            </section>
          )}
        </>
      )}

      {/* Custom listing deactivation modal */}
      {pendingDeactivation && (
        <div
          onClick={() => {
            if (!savingId) setPendingDeactivation(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0, 0, 0, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="deactivate-modal-title"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "var(--surface, #fff)",
              border: "1px solid var(--border, #e7e2dc)",
              borderRadius: 14,
              padding: 26,
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 18,
              }}
            >
              <h2 id="deactivate-modal-title" style={{ margin: 0 }}>
                Deactivate listing?
              </h2>

              <button
                type="button"
                onClick={() => setPendingDeactivation(null)}
                aria-label="Close dialog"
                disabled={savingId === pendingDeactivation.id}
                style={{
                  border: 0,
                  background: "transparent",
                  cursor: "pointer",
                  padding: 4,
                }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ marginBottom: 10 }}>
              Are you sure you want to deactivate{" "}
              <strong>{pendingDeactivation.title}</strong>?
            </p>

            <p style={{ ...muted, marginBottom: 24 }}>
              This listing will no longer be publicly available. You can
              review your inactive listings in your Seller Dashboard.
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="button button-outline"
                onClick={() => setPendingDeactivation(null)}
                disabled={savingId === pendingDeactivation.id}
              >
                Cancel
              </button>

              <button
                type="button"
                className="button button-dark"
                onClick={confirmDeactivation}
                disabled={savingId === pendingDeactivation.id}
              >
                {savingId === pendingDeactivation.id
                  ? "Deactivating..."
                  : "Deactivate listing"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
