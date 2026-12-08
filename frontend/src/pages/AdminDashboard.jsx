import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  ShieldCheck, Users, Package, ShoppingBag, CreditCard,
  RefreshCw, Eye, EyeOff, Ban, CheckCircle2, LayoutDashboard
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { getApiError } from "../services/api";

const money = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(cents || 0) / 100);

const date = (value) =>
  value ? new Date(value).toLocaleDateString() : "—";

const panel = {
  background: "var(--card, #fff)",
  border: "1px solid var(--border, #e4e4e7)",
  borderRadius: 12,
  padding: 20,
};

const button = {
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  border: "1px solid #dedee3",
  borderRadius: 8,
  padding: "8px 12px",
  background: "#fff",
  color: "#27272a",
  fontWeight: 650,
  cursor: "pointer",
  fontSize: 13,
};

function Stat({ label, value, detail, icon: Icon }) {
  return (
    <div style={panel}>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#71717a" }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
        <Icon size={19} />
      </div>
      <div style={{ fontSize: 30, fontWeight: 800, marginTop: 14, color: "#18181b" }}>
        {value}
      </div>
      <div style={{ fontSize: 12, color: "#71717a", marginTop: 5 }}>{detail}</div>
    </div>
  );
}

function Status({ active, children }) {
  return (
    <span style={{
      display: "inline-block",
      padding: "5px 9px",
      borderRadius: 30,
      fontSize: 11,
      fontWeight: 700,
      color: active ? "#b8324b" : "#15803d",
      background: active ? "#fff1f3" : "#f0fdf4",
    }}>
      {children}
    </span>
  );
}

function AdminTable({ children }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13 }}>
        {children}
      </table>
    </div>
  );
}

const th = {
  padding: "12px 10px",
  color: "#71717a",
  borderBottom: "1px solid #e4e4e7",
  whiteSpace: "nowrap",
};

const td = {
  padding: "14px 10px",
  borderBottom: "1px solid #f0f0f1",
  verticalAlign: "middle",
};

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionId, setActionId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDashboard = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError("");

    try {
      const [o, u, l] = await Promise.all([
        api.get("/admin/overview"),
        api.get("/admin/users"),
        api.get("/admin/listings"),
      ]);

      setOverview(o.data?.overview || null);
      setUsers(u.data?.users || []);
      setListings(l.data?.listings || []);
    } catch (err) {
      setError(getApiError(err, "Could not load administrator data."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) loadDashboard();
  }, [authLoading, user, loadDashboard]);

  async function moderateUser(item) {
    const banning = !item.is_banned;

    if (banning && !window.confirm(`Ban ${item.email || "this user"}?`)) return;

    const reason = banning
      ? window.prompt("Reason for banning (optional):") || ""
      : "";

    setActionId(item.id);
    setError("");
    setNotice("");

    try {
      await api.patch(
        `/admin/users/${item.id}/${banning ? "ban" : "unban"}`,
        { reason }
      );
      setNotice(banning ? "User successfully banned." : "User successfully unbanned.");
      await loadDashboard(true);
    } catch (err) {
      setError(getApiError(err, "Could not update user."));
    } finally {
      setActionId("");
    }
  }

  async function moderateListing(item) {
    const hiding = !item.admin_hidden;

    if (hiding && !window.confirm(`Hide "${item.title}" from the marketplace?`)) return;

    setActionId(item.id);
    setError("");
    setNotice("");

    try {
      await api.patch(
        `/admin/listings/${item.id}/${hiding ? "hide" : "restore"}`,
        {}
      );
      setNotice(hiding ? "Listing hidden." : "Listing restored.");
      await loadDashboard(true);
    } catch (err) {
      setError(getApiError(err, "Could not update listing."));
    } finally {
      setActionId("");
    }
  }

  if (authLoading) return <div style={{ padding: 40 }}>Checking account...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const o = overview;

  const tabs = [
    ["overview", "Overview", LayoutDashboard],
    ["users", "Users", Users],
    ["listings", "Listings", Package],
  ];

  return (
    <main style={{ maxWidth: 1250, margin: "0 auto", padding: "34px 22px 70px", color: "#18181b" }}>
      <header style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center", flexWrap: "wrap", gap: 18, marginBottom: 26
      }}>
        <div>
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            color: "#b8324b", fontSize: 12, fontWeight: 800,
            letterSpacing: 1.5, marginBottom: 8
          }}>
            <ShieldCheck size={16} /> SOUNDSTOP ADMINISTRATION
          </div>
          <h1 style={{ fontSize: 32, letterSpacing: -1, margin: 0, fontWeight: 800 }}>
            Control center.
          </h1>
          <p style={{ color: "#71717a", margin: "8px 0 0" }}>
            Monitor marketplace activity and manage the platform.
          </p>
        </div>
        <button style={button} onClick={() => loadDashboard(true)} disabled={refreshing}>
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      <nav style={{ display: "flex", flexWrap: "wrap", gap: 9, marginBottom: 22 }}>
        {tabs.map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} style={{
            ...button,
            borderColor: tab === id ? "#d94b61" : "#dedee3",
            background: tab === id ? "#fff1f3" : "#fff",
            color: tab === id ? "#b8324b" : "#52525b",
          }}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </nav>

      {error && (
        <div style={{ ...panel, color: "#b91c1c", borderColor: "#fecaca", marginBottom: 16 }}>
          {error}
        </div>
      )}

      {notice && (
        <div style={{ ...panel, color: "#15803d", borderColor: "#bbf7d0", marginBottom: 16 }}>
          {notice}
        </div>
      )}

      {loading ? (
        <div style={panel}>Loading administration data...</div>
      ) : (
        <>
          {tab === "overview" && (
            <>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 14, marginBottom: 20
              }}>
                <Stat label="Registered users" value={o?.users?.total ?? "—"}
                  detail={`${o?.users?.banned ?? 0} banned`} icon={Users} />
                <Stat label="Active listings" value={o?.listings?.active ?? "—"}
                  detail={`${o?.listings?.hidden ?? 0} hidden`} icon={Package} />
                <Stat label="Total orders" value={o?.orders?.total ?? "—"}
                  detail={`${o?.orders?.pending ?? 0} pending`} icon={ShoppingBag} />
                <Stat label="Successful payments" value={o?.payments?.successful ?? "—"}
                  detail="Completed payments" icon={CreditCard} />
              </div>

              <div style={{
                ...panel, background: "#18181b", color: "#fff",
                border: 0, marginBottom: 18
              }}>
                <div style={{ color: "#c5a6e8", fontSize: 12, fontWeight: 800, letterSpacing: 1.2 }}>
                  TOTAL SUCCESSFUL PAYMENT VOLUME
                </div>
                <div style={{ fontSize: 36, fontWeight: 800, marginTop: 8 }}>
                  {money(o?.payments?.revenue_cents)}
                </div>
                <div style={{ color: "#a1a1aa", fontSize: 12, marginTop: 5 }}>
                  Gross successful payment amounts, not platform profit.
                </div>
              </div>

              <div style={{
                display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 14
              }}>
                <Stat label="Pending orders" value={o?.orders?.pending ?? 0}
                  detail="Awaiting fulfillment" icon={ShoppingBag} />
                <Stat label="Shipped orders" value={o?.orders?.shipped ?? 0}
                  detail="Currently shipped" icon={Package} />
                <Stat label="Delivered orders" value={o?.orders?.delivered ?? 0}
                  detail="Marked delivered" icon={CheckCircle2} />
              </div>
            </>
          )}

          {tab === "users" && (
            <section style={panel}>
              <h2 style={{ margin: "0 0 5px", fontSize: 20 }}>User management</h2>
              <p style={{ color: "#71717a", fontSize: 13, margin: "0 0 18px" }}>
                Latest registered accounts · {users.length} shown
              </p>
              <AdminTable>
                <thead><tr>
                  <th style={th}>User</th><th style={th}>Joined</th>
                  <th style={th}>Status</th><th style={th}>Action</th>
                </tr></thead>
                <tbody>
                  {users.map(item => (
                    <tr key={item.id}>
                      <td style={td}>
                        <strong>{item.display_name || "Unnamed user"}</strong>
                        <div style={{ color: "#71717a", fontSize: 12 }}>{item.email}</div>
                      </td>
                      <td style={td}>{date(item.created_at)}</td>
                      <td style={td}>
                        <Status active={!!item.is_banned}>
                          {item.is_banned ? "Banned" : "Active"}
                        </Status>
                        {item.ban_reason && <div style={{ fontSize: 11, color: "#71717a", marginTop: 5 }}>{item.ban_reason}</div>}
                      </td>
                      <td style={td}>
                        <button style={button} disabled={actionId === item.id}
                          onClick={() => moderateUser(item)}>
                          {item.is_banned ? <><CheckCircle2 size={14} /> Unban</> : <><Ban size={14} /> Ban user</>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AdminTable>
              {!users.length && <p>No users found.</p>}
            </section>
          )}

          {tab === "listings" && (
            <section style={panel}>
              <h2 style={{ margin: "0 0 5px", fontSize: 20 }}>Listing moderation</h2>
              <p style={{ color: "#71717a", fontSize: 13, margin: "0 0 18px" }}>
                Review marketplace listings and hide or restore them.
              </p>
              <AdminTable>
                <thead><tr>
                  <th style={th}>Listing</th><th style={th}>Seller</th>
                  <th style={th}>Price</th><th style={th}>Status</th><th style={th}>Action</th>
                </tr></thead>
                <tbody>
                  {listings.map(item => (
                    <tr key={item.id}>
                      <td style={td}>
                        <strong>{item.title}</strong>
                        <div style={{ color: "#71717a", fontSize: 12 }}>Added {date(item.created_at)}</div>
                      </td>
                      <td style={td}>
                        {item.seller_store_name || "Seller"}
                        <div style={{ color: "#71717a", fontSize: 12 }}>{item.seller_email}</div>
                      </td>
                      <td style={td}>{money(item.price_cents)}</td>
                      <td style={td}>
                        <Status active={!!item.admin_hidden}>
                          {item.admin_hidden ? "Hidden" : item.status}
                        </Status>
                        {item.admin_hidden_reason && <div style={{ fontSize: 11, color: "#71717a", marginTop: 5 }}>{item.admin_hidden_reason}</div>}
                      </td>
                      <td style={td}>
                        <button style={button} disabled={actionId === item.id}
                          onClick={() => moderateListing(item)}>
                          {item.admin_hidden ? <><Eye size={14} /> Restore</> : <><EyeOff size={14} /> Hide</>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AdminTable>
              {!listings.length && <p>No listings found.</p>}
            </section>
          )}
        </>
      )}
    </main>
  );
}
