
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowUpRight, UserRound, UploadCloud, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { getApiError } from "../services/api";

export function Account() {
  const { user, loading, logout } = useAuth();

  if (loading) return <main className="shell page-main"><p className="loading-state">Loading account...</p></main>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <main className="shell page-main simple-page">
      <p className="eyebrow">YOUR SOUNDSTOP</p>
      <h1>Your account.</h1>
      <div className="account-panel">
        <div className="account-avatar"><UserRound size={30} /></div>
        <div><h2>{user.displayName || "Music lover"}</h2><p>{user.email}</p></div>
      </div>
      <div className="account-links">
        <Link to="/orders">Your orders <ArrowUpRight /></Link>
        <Link to="/addresses">Saved addresses <ArrowUpRight /></Link>
        <Link to="/seller/dashboard">Seller dashboard <ArrowUpRight /></Link>
        <Link to="/sell">Sell music <ArrowUpRight /></Link>
      </div>
      <button className="button button-outline" onClick={logout}>Sign out</button>
    </main>
  );
}

export function Sell() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    price: "",
    condition: "very_good",
    inventory_quantity: "1",
    brand: "",
    release_year: "",
    category_id: "",
    store_name: "",
    store_description: "",
  });

  const [files, setFiles] = useState([]);
  const [primaryIndex, setPrimaryIndex] = useState(0);
  const [previews, setPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.get("/categories")
      .then(({ data }) => setCategories(data.categories || []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);

    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  if (authLoading) {
    return <main className="shell page-main"><p className="loading-state">Loading...</p></main>;
  }

  if (!user) return <Navigate to="/login" replace />;

  function updateField(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function selectFiles(event) {
    const selected = Array.from(event.target.files || []);

    if (selected.length > 5) {
      setError("You can upload a maximum of five images.");
      event.target.value = "";
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (selected.some((file) => !allowedTypes.includes(file.type))) {
      setError("Only JPEG, PNG, and WebP images are supported.");
      event.target.value = "";
      return;
    }

    if (selected.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Each image must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setError("");
    setFiles(selected);
    setPrimaryIndex(0);
    event.target.value = "";
  }

  function removeFile(index) {
    setFiles((previous) => previous.filter((_, i) => i !== index));
    setPrimaryIndex((previous) => {
      if (index === previous) return 0;
      if (index < previous) return previous - 1;
      return previous;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const priceCents = Math.round(Number(form.price) * 100);
    const quantity = Number(form.inventory_quantity);
    const year = form.release_year === "" ? null : Number(form.release_year);

    if (!Number.isFinite(priceCents) || priceCents < 0) {
      setError("Enter a valid product price.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 0) {
      setError("Enter a valid inventory quantity.");
      return;
    }

    if (year !== null && (!Number.isInteger(year) || year < 1000 || year > 9999)) {
      setError("Enter a valid four-digit release year.");
      return;
    }

    if (!form.store_name.trim()) {
      setError("Enter your store name to create your seller profile.");
      return;
    }

    setSubmitting(true);

    let productId = null;

    try {
      // Create the seller profile. A 409 means one already exists.
      try {
        await api.post("/sellers", {
          store_name: form.store_name.trim(),
          store_description: form.store_description.trim(),
        });
      } catch (err) {
        if (err.response?.status !== 409) throw err;
      }

      // Create the product.
      const { data } = await api.post("/products", {
        title: form.title.trim(),
        description: form.description.trim(),
        price_cents: priceCents,
        condition: form.condition,
        inventory_quantity: quantity,
        brand: form.brand.trim() || null,
        release_year: year,
      });

      productId = data.product.id;

      // Assign the selected category.
      if (form.category_id) {
        await api.post(`/products/${productId}/categories`, {
          category_ids: [form.category_id],
        });
      }

      // Upload product images.
      if (files.length > 0) {
        const imageData = new FormData();
        files.forEach((file) => imageData.append("images", file));

        await api.post(`/products/${productId}/images`, imageData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        // Retrieve uploaded image IDs and set the selected primary image.
        const { data: imageResponse } = await api.get(
          `/products/${productId}/images`,
        );

        const uploadedImages = imageResponse.images || [];
        const primaryImage = uploadedImages[primaryIndex];

        if (primaryImage) {
          await api.patch(
            `/products/${productId}/images/${primaryImage.id}/primary`,
          );
        }
      }

      setMessage("Your listing was created successfully!");
      setTimeout(() => navigate(`/browse/${productId}`), 1200);
    } catch (err) {
      if (productId) {
        setError(
          `Your product was created, but a later step failed: ${getApiError(err)}. You can still view your listing.`,
        );
        setMessage("Product listing created.");
      } else {
        setError(getApiError(err, "Could not create your listing."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="shell page-main seller-page">
      <div className="seller-layout">
        <div>
          <p className="eyebrow">PASS THE MUSIC ON</p>
          <h1>Give your music<br /><em>a new home.</em></h1>
          <p className="intro-copy">
            Create a listing with clear photos, a description, condition, and price.
          </p>
          <p className="help-copy">
            SoundStop connects independent sellers with people looking for their next favorite record.
          </p>
        </div>

        <div className="seller-form-placeholder">
          <p className="eyebrow">SELLER LISTINGS</p>
          <h2>Create your listing.</h2>

          {error && <div className="notice notice-error">{error}</div>}
          {message && <div className="notice">{message}</div>}

          <form onSubmit={handleSubmit}>
            <h3>Seller profile</h3>

            <div className="filter-field">
              <label htmlFor="store_name">Store name</label>
              <input id="store_name" name="store_name" required
                maxLength={120} value={form.store_name} onChange={updateField}
                placeholder="Your record store name" />
            </div>

            <div className="filter-field">
              <label htmlFor="store_description">Store description</label>
              <textarea id="store_description" name="store_description"
                maxLength={1000} value={form.store_description}
                onChange={updateField} rows={3} />
            </div>

            <h3>Product details</h3>

            <div className="filter-field">
              <label htmlFor="title">Product title</label>
              <input id="title" name="title" required maxLength={200}
                value={form.title} onChange={updateField}
                placeholder="Album or product name" />
            </div>

            <div className="filter-field">
              <label htmlFor="description">Description</label>
              <textarea id="description" name="description"
                maxLength={5000} rows={4} value={form.description}
                onChange={updateField} placeholder="Describe your item..." />
            </div>

            <div className="filter-field">
              <label htmlFor="price">Price (USD)</label>
              <input id="price" name="price" type="number" required
                min="0" step="0.01" value={form.price} onChange={updateField}
                placeholder="19.99" />
            </div>

            <div className="filter-field">
              <label htmlFor="condition">Condition</label>
              <select id="condition" name="condition" value={form.condition}
                onChange={updateField}>
                <option value="new">New</option>
                <option value="like_new">Like new</option>
                <option value="very_good">Very good</option>
                <option value="good">Good</option>
                <option value="acceptable">Acceptable</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="inventory_quantity">Quantity</label>
              <input id="inventory_quantity" name="inventory_quantity"
                type="number" min="0" step="1" required
                value={form.inventory_quantity} onChange={updateField} />
            </div>

            <div className="filter-field">
              <label htmlFor="category_id">Category</label>
              <select id="category_id" name="category_id"
                value={form.category_id} onChange={updateField}>
                <option value="">Choose a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="brand">Label / Brand</label>
              <input id="brand" name="brand" maxLength={120}
                value={form.brand} onChange={updateField} />
            </div>

            <div className="filter-field">
              <label htmlFor="release_year">Release year</label>
              <input id="release_year" name="release_year" type="number"
                min="1000" max="9999" value={form.release_year}
                onChange={updateField} placeholder="Optional" />
            </div>

            <h3>Product photos</h3>
            <p className="help-copy">
              Upload up to five JPEG, PNG, or WebP images. Maximum 5 MB each.
              Select which image should appear first in the marketplace.
            </p>

            <label className="button button-outline" htmlFor="product-images">
              <UploadCloud size={17} /> Choose images
            </label>
            <input id="product-images" type="file" accept="image/jpeg,image/png,image/webp"
              multiple hidden onChange={selectFiles} />

            {previews.length > 0 && (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))",
                gap: "12px",
                marginTop: "16px",
              }}>
                {previews.map((src, index) => (
                  <div key={src} style={{ position: "relative" }}>
                    <button type="button" onClick={() => removeFile(index)}
                      aria-label="Remove image"
                      style={{ position: "absolute", right: 5, top: 5, zIndex: 1 }}>
                      <X size={15} />
                    </button>
                    <img src={src} alt={`Product preview ${index + 1}`}
                      onClick={() => setPrimaryIndex(index)}
                      style={{
                        width: "100%", height: 115, objectFit: "cover",
                        borderRadius: 6, cursor: "pointer",
                        border: index === primaryIndex ? "3px solid #9a7652" : "1px solid #ccc",
                      }} />
                    <button type="button" onClick={() => setPrimaryIndex(index)}
                      className="clear-button">
                      {index === primaryIndex ? "Primary image" : "Set as primary"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: "28px" }}>
            <button
              className="button button-dark"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Creating listing..." : "Publish listing"}
              <ArrowUpRight size={17} />
            </button>
          </div>
          </form>
        </div>
      </div>
    </main>
  );
}

export function Cart() {
  const { user } = useAuth();

  return (
    <main className="shell page-main simple-page">
      <p className="eyebrow">YOUR PICKS</p>
      <h1>Your cart.</h1>
      <div className="empty-state">
        <div className="empty-record">◎</div>
        <h3>Your next favorite is out there.</h3>
        <p>{user ? "Your cart experience is being connected to the marketplace." : "Sign in to keep track of the records you want."}</p>
        <Link className="button button-dark" to={user ? "/browse" : "/login"}>
          {user ? "Browse records" : "Sign in"} <ArrowUpRight size={16} />
        </Link>
      </div>
    </main>
  );
}

