import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, RefreshCw } from "lucide-react";
import api, { getApiError } from "../services/api";
import { useAuth } from "../context/AuthContext";

const money = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(cents || 0) / 100);

export default function CartPage() {
  const { user, loading: authLoading, backendReady } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [cart, setCart] = useState(null);
  const [busy, setBusy] = useState(true);
  const [workingId, setWorkingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCart = useCallback(async () => {
    if (!user || !backendReady) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get("/cart");
      setCart(data.cart || null);
    } catch (err) {
      setError(getApiError(err, "Unable to load your cart."));
    } finally {
      setBusy(false);
    }
  }, [user, backendReady]);

  useEffect(() => {
    if (!authLoading && user && backendReady) loadCart();
    if (!authLoading && !user) setBusy(false);
  }, [authLoading, user, backendReady, loadCart]);

  async function updateQuantity(productId, quantity) {
    if (quantity < 1) return;
    setWorkingId(productId);
    setError("");
    setNotice("");
    try {
      await api.patch(`/cart/items/${productId}`, { quantity });
      await loadCart();
    } catch (err) {
      setError(getApiError(err, "Could not update the quantity."));
    } finally {
      setWorkingId("");
    }
  }

  async function removeItem(productId) {
    setWorkingId(productId);
    setError("");
    setNotice("");
    try {
      await api.delete(`/cart/items/${productId}`);
      setNotice("Item removed from your cart.");
      await loadCart();
    } catch (err) {
      setError(getApiError(err, "Could not remove this item."));
    } finally {
      setWorkingId("");
    }
  }

  async function clearCart() {
    if (!window.confirm("Remove all items from your cart?")) return;
    setWorkingId("all");
    setError("");
    try {
      await api.delete("/cart");
      setCart(null);
      setNotice("Your cart has been cleared.");
    } catch (err) {
      setError(getApiError(err, "Could not clear your cart."));
    } finally {
      setWorkingId("");
    }
  }

  if (authLoading || (user && !backendReady && !error)) {
    return <main className="buyer-page"><p className="buyer-muted">Preparing your account...</p></main>;
  }

  if (!user) {
    return (
      <main className="buyer-page buyer-empty">
        <ShoppingBag size={42} />
        <h1>Your cart is waiting.</h1>
        <p>Sign in to view and manage your shopping cart.</p>
        <button className="buyer-button buyer-button-dark" onClick={() => navigate("/login", { state: { from: location.pathname } })}>Sign in</button>
      </main>
    );
  }

  const items = cart?.items || [];
  const subtotal = Number(cart?.subtotal_cents || 0);

  return (
    <main className="buyer-page">
      <div className="buyer-heading-row">
        <div>
          <p className="buyer-eyebrow">YOUR SELECTION</p>
          <h1>Your cart.</h1>
          <p className="buyer-muted">{items.length} {items.length === 1 ? "item" : "items"} in your cart</p>
        </div>
        {items.length > 0 && (
          <button className="buyer-text-button" onClick={clearCart} disabled={!!workingId}>
            <Trash2 size={15} /> Clear cart
          </button>
        )}
      </div>

      {error && <div className="buyer-alert buyer-alert-error">{error}</div>}
      {notice && <div className="buyer-alert buyer-alert-success">{notice}</div>}

      {busy ? (
        <div className="buyer-loading">Loading your cart...</div>
      ) : items.length === 0 ? (
        <div className="buyer-empty buyer-panel">
          <ShoppingBag size={38} />
          <h2>Your cart is empty.</h2>
          <p className="buyer-muted">There are plenty of records waiting to be discovered.</p>
          <Link className="buyer-button buyer-button-dark" to="/browse">Explore the collection <ArrowRight size={16} /></Link>
        </div>
      ) : (
        <div className="buyer-cart-layout">
          <section className="buyer-panel buyer-cart-items">
            {items.map((item) => (
              <article className="buyer-cart-item" key={item.product_id}>
                <div className="buyer-cart-art">
                  {item.primary_image_url
                    ? <img src={item.primary_image_url} alt={item.title} />
                    : <ShoppingBag size={30} />}
                </div>
                <div className="buyer-cart-info">
                  <Link to={`/product/${item.product_id}`} className="buyer-item-title">{item.title}</Link>
                  <p className="buyer-muted">{item.store_name || "Independent seller"}</p>
                  <p className="buyer-condition">{String(item.condition || "").replaceAll("_", " ")}</p>
                  <div className="buyer-quantity">
                    <button aria-label="Decrease quantity" disabled={!!workingId || item.quantity <= 1} onClick={() => updateQuantity(item.product_id, item.quantity - 1)}><Minus size={14} /></button>
                    <span>{item.quantity}</span>
                    <button aria-label="Increase quantity" disabled={!!workingId || item.quantity >= item.inventory_quantity} onClick={() => updateQuantity(item.product_id, item.quantity + 1)}><Plus size={14} /></button>
                  </div>
                  {item.quantity >= item.inventory_quantity && <p className="buyer-stock-note">Maximum available quantity</p>}
                </div>
                <div className="buyer-cart-price">
                  <strong>{money(item.line_total_cents)}</strong>
                  <span>{money(item.price_cents)} each</span>
                  <button aria-label={`Remove ${item.title}`} className="buyer-remove" disabled={!!workingId} onClick={() => removeItem(item.product_id)}><Trash2 size={16} /></button>
                </div>
              </article>
            ))}
          </section>

          <aside className="buyer-panel buyer-summary">
            <p className="buyer-eyebrow">ORDER SUMMARY</p>
            <h2>Subtotal</h2>
            <div className="buyer-summary-line"><span>Items ({items.length})</span><strong>{money(subtotal)}</strong></div>
            <div className="buyer-summary-line"><span>Shipping</span><span>Calculated at checkout</span></div>
            <div className="buyer-summary-line"><span>Tax</span><span>Calculated at checkout</span></div>
            <div className="buyer-summary-total"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
            <button className="buyer-button buyer-button-dark buyer-full-button" onClick={() => navigate("/checkout")}>
              Continue to checkout <ArrowRight size={16} />
            </button>
            <Link className="buyer-continue" to="/browse">Continue shopping</Link>
          </aside>
        </div>
      )}
      <button className="buyer-refresh" onClick={loadCart} disabled={busy}><RefreshCw size={14} /> Refresh cart</button>
    </main>
  );
}
