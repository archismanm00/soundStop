import { Link, NavLink, useNavigate } from "react-router-dom";
import { Disc3, Search, ShoppingBag, UserRound, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <header className="site-header">
      <nav className="navbar shell" aria-label="Main navigation">
        <Link className="brand" to="/">
          <span className="brand-mark"><Disc3 size={23} strokeWidth={2.2} /></span>
          <span>SoundStop<span className="brand-period">.</span></span>
        </Link>

        <button
          className="mobile-menu-toggle"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>

        <div className={`nav-links ${menuOpen ? "nav-links-open" : ""}`}>
          <NavLink to="/browse" onClick={() => setMenuOpen(false)}>Browse music</NavLink>
          <NavLink to="/sell" onClick={() => setMenuOpen(false)}>Sell music</NavLink>
          <Link to="/cart" className="nav-icon-link" onClick={() => setMenuOpen(false)}>
            <ShoppingBag size={18} /> <span>Cart</span>
          </Link>
          {user ? (
            <>
              <Link to="/account" className="nav-account" onClick={() => setMenuOpen(false)}>
                <UserRound size={17} /> {user.displayName || "Account"}
              </Link>
              <button className="nav-logout" onClick={handleLogout} aria-label="Sign out">
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <Link className="nav-signin" to="/login" onClick={() => setMenuOpen(false)}>Sign in</Link>
          )}
        </div>
      </nav>
    </header>
  );
}
