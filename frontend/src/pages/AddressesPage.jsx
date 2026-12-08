import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapPin, Plus, Pencil, Trash2, Star, ArrowLeft } from "lucide-react";
import api, { getApiError } from "../services/api";
import { useAuth } from "../context/AuthContext";

const emptyAddress = {
  recipient_name: "",
  phone_number: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state_region: "",
  postal_code: "",
  country_code: "US",
};

export default function AddressesPage() {
  const { user, loading: authLoading, backendReady } = useAuth();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [form, setForm] = useState(emptyAddress);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAddresses = useCallback(async () => {
    if (!user || !backendReady) return;
    setBusy(true);
    try {
      const { data } = await api.get("/addresses");
      setAddresses(data.addresses || []);
      setError("");
    } catch (err) {
      setError(getApiError(err, "Unable to load your saved addresses."));
    } finally {
      setBusy(false);
    }
  }, [user, backendReady]);

  useEffect(() => {
    if (!authLoading && user && backendReady) loadAddresses();
    if (!authLoading && !user) setBusy(false);
  }, [authLoading, user, backendReady, loadAddresses]);

  function startNew() {
    setEditingId(null);
    setForm(emptyAddress);
    setShowForm(true);
    setError("");
    setNotice("");
  }

  function startEdit(address) {
    setEditingId(address.id);
    setForm({
      recipient_name: address.recipient_name || "",
      phone_number: address.phone_number || "",
      address_line1: address.address_line1 || "",
      address_line2: address.address_line2 || "",
      city: address.city || "",
      state_region: address.state_region || "",
      postal_code: address.postal_code || "",
      country_code: address.country_code || "US",
    });
    setShowForm(true);
    setError("");
    setNotice("");
  }

  function change(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function saveAddress(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingId) {
        await api.patch(`/addresses/${editingId}`, form);
        setNotice("Address updated.");
      } else {
        await api.post("/addresses", form);
        setNotice("Address saved.");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyAddress);
      await loadAddresses();
    } catch (err) {
      setError(getApiError(err, "Could not save this address."));
    } finally {
      setSaving(false);
    }
  }

  async function makeDefault(id) {
    setError("");
    setNotice("");
    try {
      await api.patch(`/addresses/${id}/default`);
      setNotice("Default shipping address updated.");
      await loadAddresses();
    } catch (err) {
      setError(getApiError(err, "Could not change the default address."));
    }
  }

  async function deleteAddress(id) {
    if (!window.confirm("Delete this saved address?")) return;
    setError("");
    setNotice("");
    try {
      await api.delete(`/addresses/${id}`);
      setNotice("Address deleted.");
      await loadAddresses();
    } catch (err) {
      setError(getApiError(err, "Could not delete this address."));
    }
  }

  if (authLoading || (user && !backendReady && !error)) {
    return <main className="buyer-page"><p className="buyer-muted">Preparing your account...</p></main>;
  }

  if (!user) {
    return (
      <main className="buyer-page buyer-empty">
        <MapPin size={40} />
        <h1>Sign in to manage addresses.</h1>
        <button className="buyer-button buyer-button-dark" onClick={() => navigate("/login")}>Sign in</button>
      </main>
    );
  }

  return (
    <main className="buyer-page">
      <Link to="/account" className="buyer-back"><ArrowLeft size={15} /> Account</Link>
      <div className="buyer-heading-row">
        <div>
          <p className="buyer-eyebrow">DELIVERY DETAILS</p>
          <h1>Shipping addresses.</h1>
          <p className="buyer-muted">Manage the addresses used for your orders.</p>
        </div>
        {!showForm && <button className="buyer-button buyer-button-dark" onClick={startNew}><Plus size={16} /> Add address</button>}
      </div>

      {error && <div className="buyer-alert buyer-alert-error">{error}</div>}
      {notice && <div className="buyer-alert buyer-alert-success">{notice}</div>}

      {showForm && (
        <form className="buyer-panel buyer-address-form" onSubmit={saveAddress}>
          <div className="buyer-form-heading">
            <h2>{editingId ? "Edit address" : "New shipping address"}</h2>
            <button type="button" className="buyer-text-button" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
          <div className="buyer-form-grid">
            <label>Recipient name<input name="recipient_name" value={form.recipient_name} onChange={change} required maxLength="120" /></label>
            <label>Phone number<input name="phone_number" value={form.phone_number} onChange={change} required maxLength="30" /></label>
            <label className="buyer-span-2">Address line 1<input name="address_line1" value={form.address_line1} onChange={change} required maxLength="255" /></label>
            <label className="buyer-span-2">Address line 2 (optional)<input name="address_line2" value={form.address_line2} onChange={change} maxLength="255" /></label>
            <label>City<input name="city" value={form.city} onChange={change} required maxLength="100" /></label>
            <label>State / Region<input name="state_region" value={form.state_region} onChange={change} required maxLength="100" /></label>
            <label>ZIP / Postal code<input name="postal_code" value={form.postal_code} onChange={change} required maxLength="20" /></label>
            <label>Country code<input name="country_code" value={form.country_code} onChange={change} required maxLength="2" minLength="2" /></label>
          </div>
          <button className="buyer-button buyer-button-dark" disabled={saving}>{saving ? "Saving..." : "Save address"}</button>
        </form>
      )}

      {busy ? (
        <div className="buyer-loading">Loading addresses...</div>
      ) : addresses.length === 0 ? (
        <div className="buyer-empty buyer-panel">
          <MapPin size={38} />
          <h2>No saved addresses yet.</h2>
          <p className="buyer-muted">Add a shipping address to make checkout easier.</p>
          <button className="buyer-button buyer-button-dark" onClick={startNew}><Plus size={16} /> Add your first address</button>
        </div>
      ) : (
        <div className="buyer-address-grid">
          {addresses.map((address) => (
            <article className="buyer-panel buyer-address-card" key={address.id}>
              <div className="buyer-address-top">
                <MapPin size={19} />
                {address.is_default && <span className="buyer-default"><Star size={12} fill="currentColor" /> DEFAULT</span>}
              </div>
              <h2>{address.recipient_name}</h2>
              <p>{address.address_line1}</p>
              {address.address_line2 && <p>{address.address_line2}</p>}
              <p>{address.city}, {address.state_region} {address.postal_code}</p>
              <p>{address.country_code}</p>
              {address.phone_number && <p className="buyer-muted">{address.phone_number}</p>}
              <div className="buyer-address-actions">
                {!address.is_default && <button className="buyer-text-button" onClick={() => makeDefault(address.id)}><Star size={14} /> Make default</button>}
                <button className="buyer-text-button" onClick={() => startEdit(address)}><Pencil size={14} /> Edit</button>
                <button className="buyer-text-button buyer-danger" onClick={() => deleteAddress(address.id)}><Trash2 size={14} /> Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
