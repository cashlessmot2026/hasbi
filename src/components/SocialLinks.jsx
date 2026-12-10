import { SOCIAL } from '../config.js';
import { useI18n } from '../i18n/index.jsx';

// Logos oficiales simplificados (SVG en línea, sin dependencias externas).
const InstagramLogo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <radialGradient id="ig-grad" cx="30%" cy="107%" r="150%">
        <stop offset="0" stopColor="#fdf497" />
        <stop offset="0.05" stopColor="#fdf497" />
        <stop offset="0.45" stopColor="#fd5949" />
        <stop offset="0.6" stopColor="#d6249f" />
        <stop offset="0.9" stopColor="#285AEB" />
      </radialGradient>
    </defs>
    <rect width="24" height="24" rx="6" fill="url(#ig-grad)" />
    <rect x="5" y="5" width="14" height="14" rx="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="3.4" fill="none" stroke="#fff" strokeWidth="1.8" />
    <circle cx="16.3" cy="7.7" r="1.05" fill="#fff" />
  </svg>
);

const TT = 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z';
const TiktokLogo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" rx="6" fill="#000" />
    <g transform="translate(5.4 5) scale(0.56)">
      <path fill="#25F4EE" d={TT} transform="translate(-0.9 -0.7)" />
      <path fill="#FE2C55" d={TT} transform="translate(0.9 0.7)" />
      <path fill="#fff" d={TT} />
    </g>
  </svg>
);

const FacebookLogo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#0866FF" />
    <path fill="#fff" d="M13.4 24v-8.6h2.9l.45-3.4H13.4V9.9c0-.97.28-1.65 1.68-1.65h1.75V5.2a23 23 0 0 0-2.56-.13c-2.54 0-4.27 1.55-4.27 4.39V12H7.1v3.4h2.9V24z" />
  </svg>
);

const NETWORKS = [
  { id: 'instagram', label: 'Instagram', href: SOCIAL.instagram, Logo: InstagramLogo },
  { id: 'tiktok', label: 'TikTok', href: SOCIAL.tiktok, Logo: TiktokLogo },
  { id: 'facebook', label: 'Facebook', href: SOCIAL.facebook, Logo: FacebookLogo },
];

export default function SocialLinks({ className = '' }) {
  const { t } = useI18n();
  return (
    <div className={`social ${className}`}>
      <span className="social__title">{t('followUs')}</span>
      <div className="social__row">
        {NETWORKS.map(({ id, label, href, Logo }) => (
          <a key={id} className={`social__btn social__btn--${id}`} href={href} target="_blank" rel="noopener noreferrer"
            aria-label={`${label} · @hasbi`} title={label}>
            <Logo />
          </a>
        ))}
      </div>
    </div>
  );
}
