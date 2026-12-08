import { Link } from "react-router-dom";
import { Disc3, ArrowUpRight } from "lucide-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <div>
          <Link className="brand footer-brand" to="/">
            <span className="brand-mark"><Disc3 size={22} /></span>
            <span>SoundStop<span className="brand-period">.</span></span>
          </Link>
          <p>A good record deserves another spin.</p>
        </div>
        <div className="footer-links">
          <Link to="/browse">Browse music <ArrowUpRight size={14} /></Link>
          <Link to="/sell">Sell with us <ArrowUpRight size={14} /></Link>
          <Link to="/account">Your account <ArrowUpRight size={14} /></Link>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} SoundStop Marketplace</span>
          <span>Made for music that matters.</span>
        </div>
      </div>
    </footer>
  );
}
