import { useEffect } from 'react';
import { useI18n, LANGS } from '../i18n/index.jsx';
import SocialLinks from '../components/SocialLinks.jsx';
import './landing.css';

// Landing tipo Linktree para el QR de las mesas: https://hasbi.online/#mesa
const BASE = import.meta.env.BASE_URL;
const GOOGLE_PLACE_ID = 'ChIJB1It3J-vBY8RXoj7UxXiymU';
// Abre directamente la ventana para escribir la reseña en Google.
const GOOGLE_REVIEW = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;
const TRIPADVISOR_REVIEW = 'https://www.tripadvisor.co/UserReviewEdit-g3493965-d16775089-Hasbi-San_Andres_San_Andres_Island_San_Andres_and_Providencia_Department.html';

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

// Búho de Tripadvisor (versión simplificada).
const TripadvisorLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="24" fill="#34E0A1" />
    <path d="M7.5 19.5C12 15.2 17.7 13 24 13s12 2.2 16.5 6.5" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" />
    <circle cx="16" cy="26" r="7.5" fill="#fff" stroke="#000" strokeWidth="3" />
    <circle cx="32" cy="26" r="7.5" fill="#fff" stroke="#000" strokeWidth="3" />
    <circle cx="16" cy="26" r="3.2" fill="#000" />
    <circle cx="32" cy="26" r="3.2" fill="#000" />
    <path d="M21.2 31.5 24 36l2.8-4.5" fill="none" stroke="#000" strokeWidth="2.6" strokeLinejoin="round" />
  </svg>
);

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  useEffect(() => { document.title = 'Hasbi · Bienvenido'; }, []);

  const links = [
    { id: 'menu', href: `${BASE}?mesa=1`, icon: <span className="lk__emoji">🍽️</span>, title: t('lk_menu'), sub: t('lk_menuSub'), primary: true },
    { id: 'google', href: GOOGLE_REVIEW, icon: <GoogleLogo />, title: t('lk_google'), sub: t('lk_googleSub'), stars: true },
    { id: 'tripadvisor', href: TRIPADVISOR_REVIEW, icon: <TripadvisorLogo />, title: t('lk_trip'), sub: t('lk_tripSub') },
  ];

  return (
    <div className="lk">
      <div className="lk__glow" aria-hidden="true" />
      <header className="lk__top">
        <label className="lk__lang">
          <span aria-hidden="true">🌐</span>
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('language')}>
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
        </label>
      </header>

      <main className="lk__main">
        <img className="lk__logo" src={`${BASE}brand/logo-white.png`} alt="Hasbi" width="900" height="453" />
        <p className="lk__tagline">{t('tagline')}</p>
        <p className="lk__hi">{t('lk_hi')}</p>

        <nav className="lk__links">
          {links.map((l, i) => (
            <a key={l.id} className={`lk__btn ${l.primary ? 'is-primary' : ''}`} href={l.href} style={{ '--d': `${i * 90}ms` }}
              {...(l.primary ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
              <span className="lk__icon">{l.icon}</span>
              <span className="lk__txt">
                <b>{l.title}</b>
                <small>{l.sub}</small>
                {l.stars && <i className="lk__stars" aria-hidden="true">★★★★★</i>}
              </span>
              <span className="lk__arrow flip-rtl" aria-hidden="true">›</span>
            </a>
          ))}
        </nav>
      </main>

      <footer className="lk__foot">
        <SocialLinks />
        <span>Hasbi · San Andrés Isla</span>
      </footer>
    </div>
  );
}
