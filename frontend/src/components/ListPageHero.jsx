import '../styles/ListPageLayout.css';

/**
 * Page hero header matching IT Systems page styling (detached from table panel).
 */
export default function ListPageHero({
  overline,
  titleAccent,
  titleRest,
  subtitle,
  stats = [],
  actions,
}) {
  return (
    <header className="list-page-hero">
      <div className="list-page-hero__text">
        {overline ? <span className="list-page-hero__overline">{overline}</span> : null}
        <h1 className="list-page-hero__title">
          {titleAccent ? (
            <>
              <span className="list-page-hero__title-accent">{titleAccent}</span>
              {titleRest ? ` ${titleRest}` : null}
            </>
          ) : (
            titleRest
          )}
        </h1>
        {subtitle ? <p className="list-page-hero__subtitle">{subtitle}</p> : null}
        {stats.length > 0 ? (
          <div className="list-page-hero__stats">
            {stats.map((stat) => (
              <span
                key={stat.label}
                className={`list-page-stat-chip${stat.accent ? ' list-page-stat-chip--accent' : ''}`}
              >
                {stat.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {actions ? <div className="list-page-hero__actions">{actions}</div> : null}
    </header>
  );
}
