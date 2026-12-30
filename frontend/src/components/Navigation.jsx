import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', label: 'Charts', end: true },
  { to: '/screener', label: 'Screener' },
  { to: '/news', label: 'News' },
  { to: '/watchlist', label: 'Watchlist' },
];

export default function Navigation() {
  return (
    <nav className="nav" aria-label="Primary">
      {links.map(({ to, label, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          {label}
        </NavLink>
      ))}
      <a
        className="nav-link"
        href="https://github.com/PeterMeas/Ardium"
        target="_blank"
        rel="noopener noreferrer"
      >
        Source
      </a>
    </nav>
  );
}