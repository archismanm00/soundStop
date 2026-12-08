
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  CreditCard,
  ShoppingBag,
  RefreshCw,
} from "lucide-react";
import api, { getApiError } from "../services/api";
import { useAuth } from "../context/AuthContext";

const money = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(cents || 0) / 100);

function newIdempotencyKey() {
  return crypto.randomUUID();
}

export default function CheckoutPage() {
  const { user, loading: authLoading, backendReady } = useAuth();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [preview, setPreview] = useState(null);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const idempotencyKey = useRef(newIdempotencyKey());

  const loadAddresses = useCallback(async () => {
    setLoadingAddresses(true);
    setError("");

    try {
      const { data } = await api.get("/addresses");
      const savedAddresses = data.addresses || [];

      setAddresses(savedAddresses);

      const preferred =
        savedAddresses.find((address) => address.is_default) ||
        savedAddresses[0];

      setSelectedAddressId(preferred?.id || "");
    } catch (err) {
      setError(getApiError(err, "Unable to load your shipping addresses."));
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user && backendReady) {
      loadAddresses();
    }

    if (!authLoading && !user) {
      setLoadingAddresses(false);
    }
  }, [authLoading, user, backendReady, loadAddresses]);

  useEffect(() => {
    if (!selectedAddressId) {
      setPreview(null);
      return;
    }

    let cancelled = false;

    async function loadPreview() {
      setLoadingPreview(true);
      setError("");

      try {
        const { data } = await api.post("/checkout/preview", {
          shippingAddressId: selectedAddressId,
        });

        if (!cancelled) {
          setPreview(data.data);
        }
      } catch (err) {
        if (!cancelled) {
          setPreview(null);
          setError(
            getApiError(err, "Unable to calculate your checkout total.")
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPreview(false);
        }
      }
    }

    loadPreview();

    return () => {
      cancelled = true;
    };
  }, [selectedAddressId]);

  function changeAddress(event) {
    const nextAddressId = event.target.value;

    if (nextAddressId !== selectedAddressId) {
      idempotencyKey.current = newIdempotencyKey();
      setPreview(null);
      setSelectedAddressId(nextAddressId);
    }
  }

  async function continueToPayment() {
    if (!selectedAddressId || !preview || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const { data } = await api.post(
        "/checkout/session",
        {
          shippingAddressId: selectedAddressId,
        },
        {
          headers: {
            "Idempotency-Key": idempotencyKey.current,
          },
        }
      );

      const result = data.data;

      if (result?.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }

      if (result?.orderId) {
        navigate(`/checkout/success?order_id=${result.orderId}`);
        return;
      }

      throw new Error(
        result?.message || "The payment session could not be created."
      );
    } catch (err) {
      setError(getApiError(err, "Unable to start checkout. Please try again."));
      setSubmitting(false);
    }
  }

  if (authLoading || (user && !backendReady)) {
    return (
      <main className="buyer-page">
        <p className="buyer-muted">Preparing your account...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="buyer-page buyer-empty">
        <ShoppingBag size={40} />
        <h1>Sign in to continue.</h1>
        <button
          className="buyer-button buyer-button-dark"
          onClick={() =>
            navigate("/login", {
              state: { from: "/checkout" },
            })
          }
        >
          Sign in
        </button>
      </main>
    );
  }

  const totals = preview?.totals;
  const selectedAddress = addresses.find(
    (address) => address.id === selectedAddressId
  );

  return (
    <main className="buyer-page">
      <Link to="/cart" className="buyer-back">
        <ArrowLeft size={15} /> Back to cart
      </Link>

      <div className="buyer-heading-row">
        <div>
          <p className="buyer-eyebrow">SECURE CHECKOUT</p>
          <h1>Complete your order.</h1>
          <p className="buyer-muted">
            Review your delivery details and order total.
          </p>
        </div>
      </div>

      {error && (
        <div className="buyer-alert buyer-alert-error">
          {error}
        </div>
      )}

      {loadingAddresses ? (
        <div className="buyer-loading">Loading your addresses...</div>
      ) : addresses.length === 0 ? (
        <div className="buyer-empty buyer-panel">
          <MapPin size={38} />
          <h2>No shipping address found.</h2>
          <p className="buyer-muted">
            Add a shipping address before continuing to payment.
          </p>
          <Link
            className="buyer-button buyer-button-dark"
            to="/addresses"
          >
            Add shipping address <ArrowRight size={16} />
          </Link>
        </div>
      ) : (
        <div className="buyer-cart-layout">
          <section className="buyer-panel buyer-cart-items">
            <div className="buyer-form-heading">
              <h2>
                <MapPin size={19} /> Shipping address
              </h2>
              <Link to="/addresses" className="buyer-text-button">
                Manage addresses
              </Link>
            </div>

            <label className="buyer-checkout-label">
              Deliver to
              <select
                value={selectedAddressId}
                onChange={changeAddress}
                className="buyer-checkout-select"
              >
                {addresses.map((address) => (
                  <option key={address.id} value={address.id}>
                    {address.recipient_name} — {address.address_line1},{" "}
                    {address.city}
                    {address.is_default ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {selectedAddress && (
              <div className="buyer-checkout-address">
                <strong>{selectedAddress.recipient_name}</strong>
                <p>{selectedAddress.address_line1}</p>
                {selectedAddress.address_line2 && (
                  <p>{selectedAddress.address_line2}</p>
                )}
                <p>
                  {selectedAddress.city},{" "}
                  {selectedAddress.state_region}{" "}
                  {selectedAddress.postal_code}
                </p>
                <p>{selectedAddress.country_code}</p>
                <p>{selectedAddress.phone_number}</p>
              </div>
            )}

            <div className="buyer-checkout-payment-note">
              <CreditCard size={20} />
              <div>
                <strong>Payment secured by Stripe</strong>
                <p>
                  You'll be redirected to Stripe's secure checkout page
                  to complete your card payment.
                </p>
              </div>
            </div>
          </section>

          <aside className="buyer-panel buyer-summary">
            <p className="buyer-eyebrow">ORDER SUMMARY</p>
            <h2>Your order</h2>

            {loadingPreview ? (
              <div className="buyer-loading">
                Calculating your order...
              </div>
            ) : preview ? (
              <>
                <p className="buyer-muted">
                  {preview.itemCount}{" "}
                  {preview.itemCount === 1 ? "item" : "items"}
                </p>

                {preview.items.map((item) => (
                  <div
                    className="buyer-summary-line"
                    key={item.productId}
                  >
                    <span>
                      {item.title} × {item.quantity}
                    </span>
                    <strong>{money(item.lineTotalCents)}</strong>
                  </div>
                ))}

                <div className="buyer-summary-line">
                  <span>Subtotal</span>
                  <strong>{money(totals.subtotalCents)}</strong>
                </div>

                <div className="buyer-summary-line">
                  <span>Shipping</span>
                  <span>{money(totals.shippingCents)}</span>
                </div>

                <div className="buyer-summary-line">
                  <span>Tax</span>
                  <span>{money(totals.taxCents)}</span>
                </div>

                {totals.discountCents > 0 && (
                  <div className="buyer-summary-line">
                    <span>Discount</span>
                    <span>-{money(totals.discountCents)}</span>
                  </div>
                )}

                <div className="buyer-summary-total">
                  <span>Total</span>
                  <strong>{money(totals.totalCents)}</strong>
                </div>

                <button
                  className="buyer-button buyer-button-dark buyer-full-button"
                  onClick={continueToPayment}
                  disabled={
                    submitting ||
                    loadingPreview ||
                    !selectedAddressId ||
                    !preview
                  }
                >
                  {submitting
                    ? "Connecting to Stripe..."
                    : "Continue to payment"}
                  {!submitting && <ArrowRight size={16} />}
                </button>
              </>
            ) : (
              <p className="buyer-muted">
                Your order preview is not available. Please try again.
              </p>
            )}
          </aside>
        </div>
      )}

      <Link to="/cart" className="buyer-continue">
        <RefreshCw size={14} /> Return to cart
      </Link>
    </main>
  );
}
