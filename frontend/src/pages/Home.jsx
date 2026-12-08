import { Link } from "react-router-dom";
import { ArrowUpRight, Disc3, Headphones, Repeat2 } from "lucide-react";

export default function Home() {
  return (
    <main>
      <section className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><span /> THE HOME OF PHYSICAL MUSIC</p>
          <h1>Find your next<br />favorite <em>record.</em></h1>
          <p className="hero-description">
            Explore vinyl, CDs, and cassettes from independent sellers.
            Discover something rare. Give a favorite another spin.
          </p>
          <div className="hero-actions">
            <Link to="/browse" className="button button-dark">Explore the collection <ArrowUpRight size={17} /></Link>
            <Link to="/sell" className="text-link">Have records to sell? <span>→</span></Link>
          </div>
          <div className="hero-note">
            <span className="hero-note-line" />
            <span>GOOD MUSIC FINDS A WAY.</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-stamp">EST.<br /><strong>2026</strong></div>
          <div className="hero-record">
            <div className="hero-record-label">
              <span>SOUND</span><Disc3 size={34} /><span>STOP</span>
            </div>
          </div>
          <div className="hero-side-note">SIDE A — THE GOOD STUFF</div>
          <div className="hero-index">SS / 001</div>
        </div>
      </section>

      <section className="manifesto">
        <div className="shell manifesto-inner">
          <p className="eyebrow">MORE THAN A MARKETPLACE</p>
          <h2>Keep the music.<br /><em>Pass it on.</em></h2>
          <div className="manifesto-right">
            <p>From first pressings to well-loved classics, SoundStop connects music lovers with the physical records worth holding onto.</p>
            <Link to="/browse" className="text-link">Find your next favorite <ArrowUpRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section className="value-section shell">
        <div className="section-heading">
          <div><p className="eyebrow">THE SOUNDSTOP WAY</p><h2>Good things come<br />around again.</h2></div>
          <span className="section-number">01 — 03</span>
        </div>
        <div className="value-grid">
          <article><Disc3 /><span>01 / DISCOVER</span><h3>Find the one.</h3><p>Browse a growing collection of physical music from independent sellers.</p></article>
          <article><Repeat2 /><span>02 / RECIRCULATE</span><h3>Give it another life.</h3><p>Pass along records that deserve to be heard, held, and loved again.</p></article>
          <article><Headphones /><span>03 / CONNECT</span><h3>Made by music people.</h3><p>Build a collection through a community that cares about the format.</p></article>
        </div>
      </section>

      <section className="sell-banner">
        <div className="shell sell-banner-inner">
          <div><p className="eyebrow">YOUR SHELF. SOMEONE ELSE'S SOUNDTRACK.</p><h2>Ready to let go<br />of a good record?</h2></div>
          <Link to="/sell" className="button button-paper">Start selling <ArrowUpRight size={17} /></Link>
        </div>
      </section>
    </main>
  );
}
