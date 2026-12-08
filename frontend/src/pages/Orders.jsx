
import { useCallback, useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  Package,
  Truck,
  CheckCircle2,
  Clock3,
  RefreshCw,
  ShoppingBag,
  CreditCard,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
//import { api, getApiError } from "../lib/api";
import api, { getApiError } from "../services/api";

const money = (cents, currency = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
  }).format(Number(cents || 0) / 100);

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const titleCase = (value) =>
  String(value || "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const fulfillmentDetails = {
  unfulfilled: {
    label: "Preparing",
    icon: Clock3,
    color: "#b7791f",
    background: "#fff7e6",
  },
  processing: {
    label: "Processing",
    icon: Clock3,
    color: "#b7791f",
    background: "#fff7e6",
  },
  shipped: {
    label: "Shipped",
    icon: Truck,
    color: "#2563eb",
    background: "#eff6ff",
  },
  delivered: {
    label: "Delivered",
    icon: CheckCircle2,
    color: "#15803d",
    background: "#f0fdf4",
  },
};

function StatusBadge({ status, type = "fulfillment" }) {
  const details =
    type === "fulfillment"
      ? fulfillmentDetails[String(status || "").toLowerCase()]
      : null;

  const color = details?.color || "#52525b";
  const background = details?.background || "#f4f4f5";
  const Icon = details?.icon || Package;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        borderRadius: 999,
        padding: "6px 11px",
        fontSize: 12,
        fontWeight: 650,
        color,
        background,
        whiteSpace: "nowrap",
      }}
    >
      <Icon size={14} />
      {details?.label || titleCase(status)}
    </span>
  );
}

function OrderItem({ item, currency }) {
  const fulfillment = String(
    item.fulfillment_status || "unfulfilled"
  ).toLowerCase();

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 16,
        padding: "18px 0",
        borderTop: "1px solid #e5e7eb",
      }}
    >
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <div style={{ fontWeight: 650, color: "#18181b" }}>
          {item.product_name || "Product"}
        </div>

        {item.product_condition && (
          <div style={{ color: "#71717a", fontSize: 13, marginTop: 4 }}>
            Condition: {titleCase(item.product_condition)}
          </div>
        )}

        {item.seller_store_name && (
          <div style={{ color: "#71717a", fontSize: 13, marginTop: 4 }}>
            Sold by {item.seller_store_name}
          </div>
        )}

        <div style={{ color: "#71717a", fontSize: 13, marginTop: 6 }}>
          Quantity: {item.quantity}
          {" · "}
          {money(item.unit_price_cents, currency)} each
        </div>

        <div style={{ marginTop: 12 }}>
          <StatusBadge status={fulfillment} />
        </div>

        {item.tracking_number && (
          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 8,
              background: "#f4f4f5",
              maxWidth: 360,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                fontSize: 12,
                color: "#71717a",
                marginBottom: 5,
              }}
            >
              <Truck size={14} />
              Tracking ID
            </div>
            <div
              style={{
                fontWeight: 700,
                fontSize: 14,
                color: "#18181b",
                overflowWrap: "anywhere",
              }}
            >
              {item.tracking_number}
            </div>
          </div>
        )}

        {item.shipped_at && (
          <div style={{ color: "#71717a", fontSize: 12, marginTop: 7 }}>
            Shipped on {formatDate(item.shipped_at)}
          </div>
        )}

        {item.delivered_at && (
          <div style={{ color: "#71717a", fontSize: 12, marginTop: 4 }}>
            Delivered on {formatDate(item.delivered_at)}
          </div>
        )}
      </div>

      <div
        style={{
          fontWeight: 700,
          color: "#18181b",
          whiteSpace: "nowrap",
        }}
      >
        {money(item.line_total_cents, currency)}
      </div>
    </div>
  );
}

export default function Orders() {
  const { user, loading: authLoading } = useAuth();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await api.get("/orders");

      const result =
        response.data?.orders ??
        response.data?.data?.orders ??
        (Array.isArray(response.data) ? response.data : []);

      setOrders(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(getApiError(err, "Could not load your orders."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      loadOrders();
    }
  }, [authLoading, user, loadOrders]);

  if (authLoading) {
    return (
      <div style={{ padding: 48, textAlign: "center", color: "#71717a" }}>
        Checking your account...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const totalItems = orders.reduce(
    (total, order) => total + (order.items?.length || 0),
    0
  );

  return (
    <main
      style={{
        maxWidth: 1050,
        margin: "0 auto",
        padding: "36px 22px 64px",
        color: "#18181b",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          marginBottom: 28,
        }}
      >
        <div>
          <div
            style={{
              color: "#71717a",
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 1.5,
              marginBottom: 8,
            }}
          >
            YOUR ACCOUNT
          </div>
          <h1
            style={{
              fontSize: 32,
              fontWeight: 750,
              letterSpacing: -1,
              margin: 0,
            }}
          >
            My Orders
          </h1>
          <p style={{ color: "#71717a", margin: "8px 0 0" }}>
            View your purchases and follow their fulfillment progress.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadOrders(true)}
          disabled={loading || refreshing}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            border: "1px solid #e4e4e7",
            borderRadius: 9,
            background: "#fff",
            padding: "10px 15px",
            fontWeight: 650,
            cursor: "pointer",
            opacity: loading || refreshing ? 0.6 : 1,
          }}
        >
          <RefreshCw
            size={15}
            style={{
              animation: refreshing ? "spin 1s linear infinite" : "none",
            }}
          />
          Refresh
        </button>
      </div>

      {!loading && !error && orders.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div style={summaryCard}>
            <ShoppingBag size={18} />
            <div>
              <div style={summaryValue}>{orders.length}</div>
              <div style={summaryLabel}>Orders</div>
            </div>
          </div>

          <div style={summaryCard}>
            <Package size={18} />
            <div>
              <div style={summaryValue}>{totalItems}</div>
              <div style={summaryLabel}>Items purchased</div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={messageCard}>Loading your orders...</div>
      ) : error ? (
        <div style={messageCard}>
          <div style={{ color: "#b91c1c", fontWeight: 650 }}>{error}</div>
          <button
            type="button"
            onClick={() => loadOrders()}
            style={retryButton}
          >
            Try again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div style={{ ...messageCard, padding: "55px 24px" }}>
          <ShoppingBag size={38} color="#a1a1aa" />
          <h2 style={{ margin: "16px 0 7px", fontSize: 20 }}>
            No orders yet
          </h2>
          <p style={{ color: "#71717a", margin: "0 0 20px" }}>
            Your purchases will appear here once you place an order.
          </p>
          <Link
            to="/"
            style={{
              display: "inline-block",
              background: "#18181b",
              color: "#fff",
              padding: "11px 18px",
              borderRadius: 8,
              textDecoration: "none",
              fontWeight: 650,
            }}
          >
            Continue shopping
          </Link>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>
          {orders.map((order) => {
            const currency = order.currency || "USD";
            const items = Array.isArray(order.items) ? order.items : [];

            return (
              <section
                key={order.id}
                style={{
                  border: "1px solid #e4e4e7",
                  borderRadius: 13,
                  background: "#fff",
                  padding: "20px 22px",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.025)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 14,
                    paddingBottom: 17,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 750, fontSize: 15 }}>
                      Order #{String(order.id).slice(0, 8).toUpperCase()}
                    </div>
                    <div
                      style={{
                        color: "#71717a",
                        fontSize: 13,
                        marginTop: 5,
                      }}
                    >
                      Placed {formatDate(order.created_at)}
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <StatusBadge
                      status={order.status}
                      type="order"
                    />
                    <span
                      style={{
                        ...paymentBadge,
                        color:
                          order.payment_status === "succeeded"
                            ? "#15803d"
                            : "#a16207",
                        background:
                          order.payment_status === "succeeded"
                            ? "#f0fdf4"
                            : "#fffbeb",
                      }}
                    >
                      <CreditCard size={13} />
                      {titleCase(order.payment_status)}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    gap: 8,
                    borderTop: "1px solid #e5e7eb",
                    paddingTop: 14,
                    marginBottom: 2,
                  }}
                >
                  <span style={{ color: "#71717a", fontSize: 13 }}>
                    Items in this order: {items.length}
                  </span>
                  <span style={{ fontWeight: 750 }}>
                    Order total: {money(order.total_cents, currency)}
                  </span>
                </div>

                {items.length > 0 ? (
                  items.map((item) => (
                    <OrderItem
                      key={item.id}
                      item={item}
                      currency={currency}
                    />
                  ))
                ) : (
                  <div
                    style={{
                      borderTop: "1px solid #e5e7eb",
                      paddingTop: 16,
                      color: "#71717a",
                      fontSize: 13,
                    }}
                  >
                    No item details are available for this order.
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </main>
  );
}

const summaryCard = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  border: "1px solid #e4e4e7",
  borderRadius: 10,
  padding: "13px 17px",
  minWidth: 150,
  background: "#fff",
};

const summaryValue = {
  fontWeight: 750,
  fontSize: 18,
};

const summaryLabel = {
  color: "#71717a",
  fontSize: 12,
  marginTop: 2,
};

const messageCard = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  textAlign: "center",
  gap: 8,
  border: "1px solid #e4e4e7",
  borderRadius: 13,
  padding: 30,
  background: "#fff",
};

const retryButton = {
  marginTop: 10,
  border: 0,
  borderRadius: 8,
  padding: "10px 16px",
  background: "#18181b",
  color: "#fff",
  fontWeight: 650,
  cursor: "pointer",
};

const paymentBadge = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  borderRadius: 999,
  padding: "6px 11px",
  fontSize: 12,
  fontWeight: 650,
};
