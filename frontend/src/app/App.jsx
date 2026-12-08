import AdminDashboard from "../pages/AdminDashboard";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "../context/AuthContext";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import Home from "../pages/Home";
import Browse from "../pages/Browse";
import AuthPage from "../pages/AuthPage";
import { Account, Sell } from "../pages/AccountPages";
import SellerDashboard from "../pages/SellerDashboard";
import CartPage from "../pages/CartPage";
import AddressesPage from "../pages/AddressesPage";
import CheckoutPage from "../pages/CheckoutPage";
import CheckoutResultPage from "../pages/CheckoutResultPage";
import Orders from "../pages/Orders";

function Layout({ children }) {
  return <><Navbar />{children}<Footer /></>;
}

function Protected({ children }) {
  const { user, loading, backendReady, syncError, retryProfileSync } = useAuth();
  const location = useLocation();

  if (loading) return <main className="buyer-page"><p>Loading your account...</p></main>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (!backendReady) {
    return (
      <main className="buyer-page buyer-empty">
        <h2>Connecting your SoundStop account</h2>
        <p>{syncError || "Your account is signed in. Waiting for the marketplace API..."}</p>
        <button className="buyer-button buyer-button-dark" onClick={retryProfileSync}>Retry connection</button>
      </main>
    );
  }

  return children;
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<AuthPage mode="reset" />} />
        <Route path="/orders" element={<Orders />} />

        <Route path="/" element={<Layout><Home /></Layout>} />
        <Route path="/browse" element={<Layout><Browse /></Layout>} />
        <Route path="/product/:id" element={<Layout><Browse /></Layout>} />

        <Route path="/sell" element={<Layout><Protected><Sell /></Protected></Layout>} />
        <Route path="/seller/dashboard" element={<Layout><Protected><SellerDashboard /></Protected></Layout>} />
        <Route path="/cart" element={<Layout><CartPage /></Layout>} />
        <Route path="/account" element={<Layout><Protected><Account /></Protected></Layout>} />
        <Route path="/addresses" element={<Layout><Protected><AddressesPage /></Protected></Layout>} />

        <Route path="*" element={<Navigate to="/" replace />} />
        <Route path="/checkout" element={
              <Layout>
                <Protected>
                  <CheckoutPage />
                </Protected>
              </Layout>
            }
          />

          <Route path="/checkout/success"
            element={
              <Layout>
                <Protected>
                  <CheckoutResultPage mode="success" />
                </Protected>
              </Layout>
            }
          />

          <Route path="/checkout/cancelled"
            element={
              <Layout>
                <Protected>
                  <CheckoutResultPage mode="cancelled" />
                </Protected>
              </Layout>
            }
          />
        <Route path="/admin" element={<AdminDashboard />} />
</Routes>
    </BrowserRouter>
  );
}

export default function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>;
}

