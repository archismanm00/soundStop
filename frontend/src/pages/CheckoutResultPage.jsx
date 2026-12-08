
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, XCircle, ShoppingBag } from "lucide-react";
import api, { getApiError } from "../services/api";

export default function CheckoutResultPage({ mode }) {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("order_id");

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(mode === "success");
  const [error, setError] = useState("");

  useEffect(() => {
    if (mode !== "success" || !orderId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timer;

    async function checkOrder() {
      try {
        const { data } = await api.get(`/checkout/${orderId}`);

        if (cancelled) return;

        setOrder(data.data);
        setError("");

        const status = data.data.status;

        if (status === "pending" && attempts < 12) {
          attempts += 1;
          timer = setTimeout(checkOrder, 2000);
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiError(err, "Unable to verify your payment."));
          setLoading(false);
        }
      }
    }

    checkOrder();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, orderId]);

  if (mode === "cancelled") {
    return (
      <main className="buyer-page buyer-empty">
        <XCircle size={46} />
        <p className="buyer-eyebrow">CHECKOUT CANCELLED</p>
        <h1>Your payment wasn't completed.</h1>
        <p className="buyer-muted">
          No successful payment was recorded. You can return to your cart.
          Your pending checkout reservation may remain active until its
          expiration time.
        </p>
        <Link className="buyer-button buyer-button-dark" to="/cart">
          Return to cart <ShoppingBag size={16} />
        </Link>
        <Link className="buyer-continue" to="/browse">
          Continue shopping
        </Link>
      </main>
    );
  }

  if (!orderId) {
    return (
      <main className="buyer-page buyer-empty">
        <Clock size={42} />
        <h1>Payment verification unavailable.</h1>
        <p className="buyer-muted">
          We couldn't find the order reference. Please check your account
          or contact support.
        </p>
        <Link className="buyer-button buyer-button-dark" to="/account">
          Return to account
        </Link>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="buyer-page buyer-empty">
        <Clock size={46} />
        <p className="buyer-eyebrow">PAYMENT VERIFICATION</p>
        <h1>Confirming your payment.</h1>
        <p className="buyer-muted">
          Stripe has returned you to SoundStop. We're waiting for payment
          confirmation from our payment provider.
        </p>
        {order && <p>Order: {order.id}</p>}
        {error && <div className="buyer-alert buyer-alert-error">{error}</div>}
      </main>
    );
  }

  if (order?.status === "confirmed") {
    return (
      <main className="buyer-page buyer-empty">
        <CheckCircle2 size={48} />
        <p className="buyer-eyebrow">ORDER CONFIRMED</p>
        <h1>Thank you for your order.</h1>
        <p className="buyer-muted">
          Your payment was confirmed successfully.
        </p>
        <div className="buyer-panel">
          <p>Order ID: {order.id}</p>
          <p>
            Total:{" "}
            {(Number(order.total_cents) / 100).toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
            })}
          </p>
          <p>Payment: {order.payment_status}</p>
        </div>
        <Link className="buyer-button buyer-button-dark" to="/browse">
          Continue shopping
        </Link>
      </main>
    );
  }

  return (
    <main className="buyer-page buyer-empty">
      <Clock size={44} />
      <h1>Payment status: {order?.status || "Unknown"}.</h1>
      <p className="buyer-muted">
        {error ||
          "Your order has not been confirmed. Please check again shortly."}
      </p>
      {order && <p>Order ID: {order.id}</p>}
      <Link className="buyer-button buyer-button-dark" to="/browse">
        Continue shopping
      </Link>
    </main>
  );
}
